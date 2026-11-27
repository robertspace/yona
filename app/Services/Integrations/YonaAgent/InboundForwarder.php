<?php

namespace App\Services\Integrations\YonaAgent;

use App\Messaging\MessagePreview;
use App\Messaging\Stickers\StickerMessage;
use App\Models\Attachment;
use App\Models\Channel\Yona;
use App\Models\Contact;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\Messages\OutboundMentionsBuilder;
use Illuminate\Support\Facades\Log;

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

    /**
     * Tin kèm tệp: agent tự tải tệp theo link ngay trong lời gọi này, nên chờ lâu hơn lời gọi thường. Vẫn dưới
     * hạn worker hàng đợi `media` (150 giây).
     */
    private const SEND_WITH_FILES_TIMEOUT_SECONDS = 90;

    public function __construct(
        private readonly YonaAgentClient $client,
        private readonly PendingPermissions $pendingPermissions,
        private readonly AssistantGroupMembers $groupMembers,
        private readonly MessagePreview $preview,
        private readonly AccountPeopleSync $peopleSync,
    ) {}

    public function forward(Conversation $conversation, Message $stored): void
    {
        if (! $conversation->inbox->activeBot()) {
            return;
        }

        $message = $conversation->presentMessage($stored);

        $isSticker = StickerMessage::isSticker($message);
        // Ảnh của sticker là đính kèm của nó dù kênh lưu dưới loại tệp nào.
        $attachments = $message->attachments->filter(
            fn (Attachment $attachment) => ($isSticker || in_array($attachment->file_type, Attachment::FILE_BEARING_TYPES, true))
                && ($attachment->hasFile() || filled($attachment->external_url)),
        )->take(self::AGENT_FILES_PER_MESSAGE);
        $text = $this->preview->replacesContent($message) ? $this->preview->for($message) : (string) $message->content;

        if ($message->message_type !== Message::TYPE_INCOMING || $message->private || (blank($text) && $attachments->isEmpty())) {
            return;
        }

        $key = ConversationKey::of($conversation);
        $sender = $this->senderOf($conversation, $message);
        $verdict = strtolower(trim($text));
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

        $this->peopleSync->syncIfStale($conversation, $this->senderUserId($conversation, $message));

        $isGroup = $this->groupMembers->isGroup($conversation);
        [$fileLinks, $undeliveredNames] = $this->fileLinks($attachments);

        $this->client->call('message.send', [
            'conversationId' => $key,
            'clientMessageId' => ClientMessageId::of($stored),
            'chatKind' => $isGroup ? 'group' : 'direct',
            ...($isGroup ? [
                'mentionsAgent' => $this->mentionsAssistant($conversation, $message),
                'chatMembers' => array_column($this->groupMembers->of($conversation), 'name'),
            ] : []),
            'sender' => $sender,
            'text' => $this->withUndeliveredNote($text, $undeliveredNames),
            'fileLinks' => $fileLinks,
        ], $fileLinks === [] ? null : self::SEND_WITH_FILES_TIMEOUT_SECONDS);

        Log::info('[YonaAgent] message forwarded', ['conversation' => $key, 'message' => $stored->id, 'sender' => $sender['id']]);
    }

    /**
     * Ảnh, tệp khách gửi kèm đi sang agent dưới dạng link ký trên chính site này; agent tự tải về. Đẩy nội dung
     * tệp qua đường tới agent chậm hơn nhiều (đường đó có thể chỉ vài chục KB/giây). Tệp quá hạn mức thì báo trong
     * tin, chữ của tin vẫn tới agent.
     *
     * @param  iterable<Attachment>  $attachments
     * @return array{0: list<array{url: string, name: string}>, 1: list<string>} link tệp, tên tệp không gửi được
     */
    private function fileLinks(iterable $attachments): array
    {
        $links = [];
        $undeliveredNames = [];

        foreach ($attachments as $attachment) {
            $url = (int) $attachment->byte_size > self::AGENT_FILE_LIMIT_BYTES ? '' : $attachment->linkUrl();

            if ($url === '') {
                $undeliveredNames[] = $attachment->linkFilename();

                continue;
            }

            $links[] = ['url' => $url, 'name' => $attachment->linkFilename()];
        }

        return [$links, $undeliveredNames];
    }

    /** @param  list<string>  $undeliveredNames */
    private function withUndeliveredNote(string $text, array $undeliveredNames): string
    {
        return $undeliveredNames === []
            ? $text
            : trim($text."\n\n[attachment not delivered: ".implode(', ', $undeliveredNames).']');
    }

    // Tin nhóm: contact của hội thoại là cả nhóm, người viết thật nằm ở `content_attributes.sender`.
    /** @return array{external_id: string, name?: string}|null */
    private function groupAuthorOf(Message $message): ?array
    {
        $groupAuthor = $message->content_attributes['sender'] ?? null;

        return is_array($groupAuthor) && filled($groupAuthor['external_id'] ?? null) ? $groupAuthor : null;
    }

    private function sourceIdOf(Conversation $conversation, Message $message): ?string
    {
        $groupAuthor = $this->groupAuthorOf($message);

        return $groupAuthor !== null ? (string) $groupAuthor['external_id'] : $conversation->contactInbox?->source_id;
    }

    // User id Yona của người viết, chỉ khi họ là người dùng Yona.
    private function senderUserId(Conversation $conversation, Message $message): ?int
    {
        return $message->sender instanceof User
            ? $message->sender->id
            : Yona::userIdFromSourceId($this->sourceIdOf($conversation, $message));
    }

    /** @return array{id: string, name: string} */
    private function senderOf(Conversation $conversation, Message $message): array
    {
        $person = $message->sender;
        $groupAuthor = $this->groupAuthorOf($message);
        $sourceId = $this->sourceIdOf($conversation, $message);
        $userId = $this->senderUserId($conversation, $message);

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
