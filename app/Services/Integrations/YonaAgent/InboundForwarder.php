<?php

namespace App\Services\Integrations\YonaAgent;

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

        if ($message->message_type !== Message::TYPE_INCOMING || $message->private || blank($message->content)) {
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

        $isGroup = $conversation->isThreadView();

        $this->client->call('message.send', [
            'conversationId' => $key,
            'chatKind' => $isGroup ? 'group' : 'direct',
            ...($isGroup ? [
                'mentionsAgent' => $this->mentionsAssistant($conversation, $message),
                'chatMembers' => array_column($this->groupMembers->of($conversation), 'name'),
            ] : []),
            'sender' => $sender,
            'text' => (string) $message->content,
        ]);

        Log::info('[YonaAgent] message forwarded', ['conversation' => $key, 'message' => $stored->id, 'sender' => $sender['id']]);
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

        if (array_intersect([OutboundMentionsBuilder::EVERYONE, Yona::contactSourceIdFor($assistant->id)], $mentionedIds) !== []) {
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
