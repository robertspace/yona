<?php

namespace App\Services\Conversations;

use App\Models\Conversation;
use App\Models\Message;
use App\Services\Channels\ChannelActionRegistry;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Người đang chờ mình trả lời, ở mọi kênh: hội thoại một-một mà tin cuối là của người
 * kia và chưa ai đáp lại quá một giờ, trong bảy ngày gần đây. Mốc chờ là
 * `waiting_since` (tin đến đầu tiên chưa được đáp); trả lời hoặc bấm "Không cần trả
 * lời" đều xoá mốc này, tin đến tiếp theo đặt lại.
 */
class AwaitingReply
{
    public const MIN_WAIT_MINUTES = 60;

    public const LOOKBACK_DAYS = 7;

    public const MAX_RESULTS = 20;

    // Nhóm bị loại sau khi lấy từ DB, nên lấy dư để vẫn đủ chỗ sau khi loại.
    private const CANDIDATE_MULTIPLIER = 3;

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
            ->whereRaw('('.self::lastChatMessageTypeSql().') = ?', [Message::TYPE_INCOMING])
            ->with('inbox.channel')
            ->orderBy('waiting_since')
            ->limit(self::MAX_RESULTS * self::CANDIDATE_MULTIPLIER)
            ->get()
            ->reject(fn (Conversation $conversation) => $this->isGroup($conversation))
            ->take(self::MAX_RESULTS)
            ->values();
    }

    public function dismiss(Conversation $conversation): void
    {
        $conversation->update(['waiting_since' => null]);
    }

    // Tin chat cuối (bỏ hoạt động hệ thống và ghi chú riêng) quyết định ai đang chờ ai.
    private static function lastChatMessageTypeSql(): string
    {
        return 'select messages.message_type from messages'
            .' where messages.conversation_id = conversations.id'
            .' and messages.private = false'
            .' and messages.message_type in ('.Message::TYPE_INCOMING.', '.Message::TYPE_OUTGOING.')'
            .' order by messages.created_at desc, messages.id desc limit 1';
    }

    // Trong nhóm, một tin không nhắc ai thì không phải đang chờ riêng mình.
    private function isGroup(Conversation $conversation): bool
    {
        return ChannelActionRegistry::groupMembersFor($conversation->inbox)?->isGroup($conversation) === true;
    }
}
