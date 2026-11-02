<?php

namespace App\Services\Integrations\YonaAgent;

use App\Models\Attachment;
use App\Models\Channel\Yona;
use App\Models\Contact;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\Messages\OutboundMentionsBuilder;
use App\Support\SafeHttp;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

/**
 * Tin người gửi vào hộp thư có bot Yona Agent → agent. Người gửi định danh bằng user id
 * Yona khi có (ổn định qua mọi hộp thư), không thì bằng `source_id` của liên hệ. Trả lời
 * đúng `allow`/`deny` khi đang có yêu cầu xin quyền thì thành câu trả lời cho yêu cầu đó.
 */
class InboundForwarder
{
    private const PERMISSION_VERDICTS = ['allow', 'deny'];

    /** Hạn mức một tệp agent nhận (`MAX_FILE_BYTES` của channel-api); tệp lớn hơn không gửi kèm. */
    private const AGENT_FILE_LIMIT_BYTES = 25 * 1024 * 1024;

    /** Số tệp tối đa trong một tin gửi agent (`MAX_FILES_PER_MESSAGE` của channel-api). */
    private const AGENT_FILES_PER_MESSAGE = 10;

    public function __construct(
        private readonly YonaAgentClient $client,
        private readonly PendingPermissions $pendingPermissions,
        private readonly AssistantGroupMembers $groupMembers,
    ) {}

    public function forward(Conversation $conversation, Message $stored): void
    {
        if (! $conversation->inbox->activeBot()) {
            return;
        }

        $message = $conversation->presentMessage($stored);

        $attachments = $message->attachments->filter(
            fn (Attachment $attachment) => in_array($attachment->file_type, Attachment::FILE_BEARING_TYPES, true)
                && ($attachment->hasFile() || filled($attachment->external_url))
                && (int) $attachment->byte_size <= self::AGENT_FILE_LIMIT_BYTES,
        )->take(self::AGENT_FILES_PER_MESSAGE);

        if ($message->message_type !== Message::TYPE_INCOMING || $message->private || (blank($message->content) && $attachments->isEmpty())) {
            return;
        }

        $key = ConversationKey::of($conversation);
        $sender = $this->senderOf($conversation, $message);
        $verdict = strtolower(trim((string) $message->content));
        $requestId = $this->pendingPermissions->find($key);

        if ($requestId !== null && in_array($verdict, self::PERMISSION_VERDICTS, true)) {
            $result = $this->client->call('permission.answer', [
                'conversationId' => $key,
                'sender' => $sender,
                'requestId' => $requestId,
                'verdict' => $verdict,
            ]);

            if (($result['accepted'] ?? false) === true) {
                $this->pendingPermissions->forget($key);
            }

            Log::info('[YonaAgent] permission answered', ['conversation' => $key, 'accepted' => $result['accepted'] ?? null]);

            return;
        }

        $isGroup = $this->groupMembers->isGroup($conversation);

        $this->client->call('message.send', [
            'conversationId' => $key,
            'chatKind' => $isGroup ? 'group' : 'direct',
            ...($isGroup ? [
                'mentionsAgent' => $this->mentionsAssistant($conversation, $message),
                'chatMembers' => array_column($this->groupMembers->of($conversation), 'name'),
            ] : []),
            'sender' => $sender,
            'text' => (string) $message->content,
            'files' => $this->uploadFiles($attachments),
        ]);

        Log::info('[YonaAgent] message forwarded', ['conversation' => $key, 'message' => $stored->id, 'sender' => $sender['id']]);
    }

    /**
     * Ảnh, tệp khách gửi kèm được tải lên agent trước để nó đọc được cùng tin.
     *
     * @param  iterable<Attachment>  $attachments
     * @return list<string> id tệp phía agent
     */
    private function uploadFiles(iterable $attachments): array
    {
        $fileIds = [];

        foreach ($attachments as $attachment) {
            $bytes = $this->contentOf($attachment);

            if ($bytes === null || $bytes === '' || strlen($bytes) > self::AGENT_FILE_LIMIT_BYTES) {
                continue;
            }

            $upload = $this->client->call('files.upload', [
                'name' => $attachment->filename ?: (basename((string) ($attachment->path ?: parse_url((string) $attachment->external_url, PHP_URL_PATH))) ?: 'attachment'),
                'contentBase64' => base64_encode($bytes),
            ]);

            if (filled($upload['fileId'] ?? null)) {
                $fileIds[] = (string) $upload['fileId'];
            }
        }

        return $fileIds;
    }

    /**
     * Tệp nằm trong kho của chính bản ghi, hoặc ở nơi bản ghi trỏ tới: tin Yona chuyển sang hộp
     * thư người nhận chỉ giữ đường dẫn tới tệp gốc của người gửi.
     */
    private function contentOf(Attachment $attachment): ?string
    {
        if ($attachment->hasFile()) {
            return Storage::disk($attachment->disk)->get((string) $attachment->path);
        }

        $url = (string) $attachment->external_url;
        SafeHttp::assertPublicUrl($url);
        $response = Http::timeout(20)->withOptions(['allow_redirects' => ['max' => 3]])->get($url);

        return $response->successful() ? $response->body() : null;
    }

    /** @return array{id: string, name: string} */
    private function senderOf(Conversation $conversation, Message $message): array
    {
        $person = $message->sender;
        // Tin nhóm: contact của hội thoại là cả nhóm, người viết thật nằm ở `content_attributes.sender`.
        $groupAuthor = $message->content_attributes['sender'] ?? null;
        $groupAuthor = is_array($groupAuthor) && filled($groupAuthor['external_id'] ?? null) ? $groupAuthor : null;
        $sourceId = $groupAuthor !== null ? (string) $groupAuthor['external_id'] : $conversation->contactInbox?->source_id;
        $userId = $person instanceof User ? $person->id : Yona::userIdFromSourceId($sourceId);

        return [
            'id' => $userId !== null ? (string) $userId : (string) ($sourceId ?? "contact:{$message->sender_id}"),
            'name' => match (true) {
                $person instanceof User => $person->availableName(),
                $groupAuthor !== null => (string) ($groupAuthor['name'] ?? ''),
                $person instanceof Contact => (string) $person->name,
                default => '',
            },
        ];
    }

    // Nhóm: tin nhắc tên trợ lý (chủ hộp thư có bot), nhắc @All, hoặc trả lời một tin của trợ lý.
    private function mentionsAssistant(Conversation $conversation, Message $message): bool
    {
        $assistant = $conversation->account->owner();

        if ($assistant === null) {
            return false;
        }

        $mentionedIds = array_column(array_filter((array) ($message->content_attributes['mentions'] ?? []), 'is_array'), 'external_id');
        $assistantIds = array_filter([OutboundMentionsBuilder::EVERYONE, $this->groupMembers->assistantId($conversation)]);

        if (array_intersect($assistantIds, $mentionedIds) !== []) {
            return true;
        }

        $repliedId = $message->content_attributes['in_reply_to'] ?? null;

        return $repliedId !== null && Message::query()
            ->whereKey($repliedId)
            ->where('sender_type', $assistant->getMorphClass())
            ->where('sender_id', $assistant->id)
            ->exists();
    }
}
