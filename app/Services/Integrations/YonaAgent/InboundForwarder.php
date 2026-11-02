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
use RuntimeException;
use Throwable;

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

    /** Base64 vài trăm KB qua đường mạng tới agent có thể chậm hơn nhiều so với hạn 15 giây của lời gọi thường. */
    private const FILE_UPLOAD_TIMEOUT_SECONDS = 60;

    /** Tổng thời gian cho tệp của một tin, dưới hạn worker hàng đợi `media` (150 giây) để chữ vẫn kịp gửi. */
    private const FILE_UPLOAD_BUDGET_SECONDS = 100;

    private const FILE_UPLOAD_MIN_TIMEOUT_SECONDS = 5;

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
                && ($attachment->hasFile() || filled($attachment->external_url)),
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
        [$fileIds, $undeliveredNames] = $this->uploadFiles($attachments);

        $this->client->call('message.send', [
            'conversationId' => $key,
            'chatKind' => $isGroup ? 'group' : 'direct',
            ...($isGroup ? [
                'mentionsAgent' => $this->mentionsAssistant($conversation, $message),
                'chatMembers' => array_column($this->groupMembers->of($conversation), 'name'),
            ] : []),
            'sender' => $sender,
            'text' => $this->withUndeliveredNote((string) $message->content, $undeliveredNames),
            'files' => $fileIds,
        ]);

        Log::info('[YonaAgent] message forwarded', ['conversation' => $key, 'message' => $stored->id, 'sender' => $sender['id']]);
    }

    /**
     * Ảnh, tệp khách gửi kèm được tải lên agent trước để nó đọc được cùng tin. Tệp nào lỗi thì
     * bỏ riêng tệp đó, chữ của tin vẫn phải tới agent.
     *
     * @param  iterable<Attachment>  $attachments
     * @return array{0: list<string>, 1: list<string>} id tệp phía agent, tên tệp không gửi được
     */
    private function uploadFiles(iterable $attachments): array
    {
        $deadline = microtime(true) + self::FILE_UPLOAD_BUDGET_SECONDS;
        $fileIds = [];
        $undeliveredNames = [];

        foreach ($attachments as $attachment) {
            $timeoutSeconds = min(self::FILE_UPLOAD_TIMEOUT_SECONDS, (int) floor($deadline - microtime(true)));

            try {
                $fileIds[] = $this->uploadFile($attachment, $timeoutSeconds);
            } catch (Throwable $exception) {
                $undeliveredNames[] = $this->fileNameOf($attachment);
                Log::warning('[YonaAgent] attachment not forwarded', ['attachment' => $attachment->id, 'error' => $exception->getMessage()]);
            }
        }

        return [$fileIds, $undeliveredNames];
    }

    private function uploadFile(Attachment $attachment, int $timeoutSeconds): string
    {
        if ($timeoutSeconds < self::FILE_UPLOAD_MIN_TIMEOUT_SECONDS) {
            throw new RuntimeException('file upload time budget spent');
        }

        $bytes = $this->contentOf($attachment);

        if ($bytes === null || $bytes === '' || strlen($bytes) > self::AGENT_FILE_LIMIT_BYTES) {
            throw new RuntimeException('file missing or over the agent limit');
        }

        $upload = $this->client->call('files.upload', [
            'name' => $this->fileNameOf($attachment),
            'contentBase64' => base64_encode($bytes),
        ], $timeoutSeconds);

        return filled($upload['fileId'] ?? null)
            ? (string) $upload['fileId']
            : throw new RuntimeException('agent returned no file id');
    }

    /**
     * Tệp nằm trong kho của chính bản ghi, hoặc của bản ghi gốc mà nó trỏ tới (tin Yona chuyển
     * sang hộp thư người nhận) thì đọc thẳng trên đĩa; còn lại mới tải theo đường dẫn.
     */
    private function contentOf(Attachment $attachment): ?string
    {
        $stored = $attachment->hasFile() ? $attachment : Attachment::fromFileUrl((string) $attachment->external_url);

        if ($stored !== null) {
            return (int) $stored->byte_size <= self::AGENT_FILE_LIMIT_BYTES
                ? Storage::disk($stored->disk)->get((string) $stored->path)
                : null;
        }

        $url = (string) $attachment->external_url;
        SafeHttp::assertPublicUrl($url);
        $response = Http::timeout(20)->withOptions(['allow_redirects' => ['max' => 3]])->get($url);

        return $response->successful() ? $response->body() : null;
    }

    private function fileNameOf(Attachment $attachment): string
    {
        return $attachment->filename
            ?: (rawurldecode(basename((string) ($attachment->path ?: parse_url((string) $attachment->external_url, PHP_URL_PATH)))) ?: 'attachment');
    }

    /** @param  list<string>  $undeliveredNames */
    private function withUndeliveredNote(string $text, array $undeliveredNames): string
    {
        return $undeliveredNames === []
            ? $text
            : trim($text."\n\n[attachment not delivered: ".implode(', ', $undeliveredNames).']');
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
