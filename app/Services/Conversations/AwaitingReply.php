<?php

namespace App\Services\Conversations;

use App\Models\Conversation;
use App\Models\Message;
use App\Services\Channels\ChannelActionRegistry;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Người đang chờ mình trả lời, ở mọi kênh: hội thoại một-một mà tin cuối là của người
 * kia, còn đợi mình đáp (Message::awaitsReply), và chưa ai đáp lại quá một giờ,
 * trong bảy ngày gần đây. Mốc chờ là `waiting_since` (tin đến đầu tiên chưa được đáp);
 * trả lời hoặc bấm "Không cần trả lời" đều xoá mốc này, tin đến tiếp theo đặt lại.
 */
class AwaitingReply
{
    public const MIN_WAIT_MINUTES = 60;

    public const LOOKBACK_DAYS = 7;

    public const MAX_RESULTS = 20;

    // Tin cuối được xét sau khi lấy từ DB, nên đọc từng lô cho tới khi đủ người.
    private const CANDIDATE_BATCH = 100;

    /**
     * @param  Builder<Conversation>  $visibleConversations  hội thoại người xem được thấy trong danh sách
     * @return Collection<int, Conversation> chờ lâu nhất trước
     */
    public function in(Builder $visibleConversations): Collection
    {
        $awaiting = collect();

        $this->waitingIn($visibleConversations)
            ->addSelect(['last_chat_message_id' => self::lastChatMessage()->select('messages.id')])
            ->with('inbox.channel')
            ->orderBy('waiting_since')
            ->orderBy('conversations.id')
            ->chunk(self::CANDIDATE_BATCH, function (Collection $candidates) use ($awaiting) {
                $lastMessages = Message::query()->whereIn('id', $candidates->pluck('last_chat_message_id'))->get()->keyBy('id');
                $awaiting->push(...$candidates->filter(
                    fn (Conversation $conversation) => $lastMessages->get($conversation->last_chat_message_id)?->awaitsReply() === true
                        && ! $this->isGroup($conversation),
                ));

                return $awaiting->count() < self::MAX_RESULTS;
            });

        return $awaiting->take(self::MAX_RESULTS)->values();
    }

    public function dismiss(Conversation $conversation): void
    {
        $conversation->update(['waiting_since' => null]);
    }

    /** @param  Builder<Conversation>  $visibleConversations */
    public function dismissAll(Builder $visibleConversations): void
    {
        $this->waitingIn($visibleConversations)->update(['waiting_since' => null]);
    }

    /**
     * @param  Builder<Conversation>  $visibleConversations
     * @return Builder<Conversation>
     */
    private function waitingIn(Builder $visibleConversations): Builder
    {
        return $visibleConversations
            ->whereNull('thread_conversation_id')
            ->whereBetween('waiting_since', [now()->subDays(self::LOOKBACK_DAYS), now()->subMinutes(self::MIN_WAIT_MINUTES)])
            ->whereDoesntHave('contact', fn (Builder $contact) => $contact->where('blocked', true))
            ->where(self::lastChatMessage()->select('messages.message_type'), Message::TYPE_INCOMING);
    }

    // Tin chat cuối (bỏ hoạt động hệ thống và ghi chú riêng) quyết định ai đang chờ ai.
    /** @return Builder<Message> */
    private static function lastChatMessage(): Builder
    {
        return Message::query()
            ->whereColumn('messages.conversation_id', 'conversations.id')
            ->where('messages.private', false)
            ->whereIn('messages.message_type', [Message::TYPE_INCOMING, Message::TYPE_OUTGOING])
            ->orderByDesc('messages.created_at')
            ->orderByDesc('messages.id')
            ->limit(1);
    }

    // Trong nhóm, một tin không nhắc ai thì không phải đang chờ riêng mình.
    private function isGroup(Conversation $conversation): bool
    {
        return ChannelActionRegistry::groupMembersFor($conversation->inbox)?->isGroup($conversation) === true;
    }
}
