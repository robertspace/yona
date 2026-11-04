<?php

namespace App\Services\Conversations;

use App\Models\Conversation;
use App\Models\Message;
use App\Services\Channels\ChannelActionRegistry;
use App\Support\Messages\OnlyAcknowledges;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Người đang chờ mình trả lời, ở mọi kênh: hội thoại một-một mà tin cuối là của người
 * kia, không chỉ để ghi nhận ("ok", "dạ anh", "cảm ơn"), và chưa ai đáp lại quá một giờ,
 * trong bảy ngày gần đây. Mốc chờ là `waiting_since` (tin đến đầu tiên chưa được đáp);
 * trả lời hoặc bấm "Không cần trả lời" đều xoá mốc này, tin đến tiếp theo đặt lại.
 */
class AwaitingReply
{
    public const MIN_WAIT_MINUTES = 60;

    public const LOOKBACK_DAYS = 7;

    public const MAX_RESULTS = 20;

    // Nhóm và tin chỉ ghi nhận bị loại sau khi lấy từ DB, nên lấy dư để vẫn đủ chỗ sau khi loại.
    private const CANDIDATE_MULTIPLIER = 5;

    /**
     * @param  Builder<Conversation>  $visibleConversations  hội thoại người xem được thấy trong danh sách
     * @return Collection<int, Conversation> chờ lâu nhất trước
     */
    public function in(Builder $visibleConversations): Collection
    {
        return $visibleConversations
            ->whereNull('thread_conversation_id')
            ->whereBetween('waiting_since', [now()->subDays(self::LOOKBACK_DAYS), now()->subMinutes(self::MIN_WAIT_MINUTES)])
            ->whereDoesntHave('contact', fn (Builder $contact) => $contact->where('blocked', true))
            ->where(self::lastChatMessage()->select('messages.message_type'), Message::TYPE_INCOMING)
            ->addSelect(['last_chat_message_content' => self::lastChatMessage()->select('messages.content')])
            ->with('inbox.channel')
            ->orderBy('waiting_since')
            ->limit(self::MAX_RESULTS * self::CANDIDATE_MULTIPLIER)
            ->get()
            ->reject(fn (Conversation $conversation) => OnlyAcknowledges::in($conversation->last_chat_message_content) || $this->isGroup($conversation))
            ->take(self::MAX_RESULTS)
            ->values();
    }

    public function dismiss(Conversation $conversation): void
    {
        $conversation->update(['waiting_since' => null]);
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
