<?php

namespace App\Services\Conversations;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\Channels\ChannelActionRegistry;
use App\Support\Messages\AsksForReply;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Chiều ngược của AwaitingReply: người mình đang đợi. Hội thoại một-một mà tin chat cuối
 * là câu hỏi hay lời nhờ do người gửi (không phải bot, tự động hoá, chiến dịch), đã quá
 * vài giờ mà người kia chưa đáp, trong bảy ngày gần đây. Bỏ đợi lưu ở
 * `users.ui_settings` theo tin đang đợi: mình nhắn câu hỏi mới thì hội thoại quay lại.
 */
class AwaitingTheirReply
{
    public const MIN_WAIT_HOURS = 4;

    public const LOOKBACK_DAYS = 7;

    public const MAX_RESULTS = 20;

    public const UI_SETTINGS_KEY = 'awaiting_their_reply_dismissed';

    // Tin cuối phải là câu hỏi và hội thoại nhóm bị loại sau khi lấy, nên lấy dư nhiều.
    private const CANDIDATE_LIMIT = 200;

    // Mỗi hội thoại bỏ đợi giữ một mục; giữ gọn ui_settings bằng cách chỉ nhớ các lần gần nhất,
    // đủ cho mọi ứng viên để "Bỏ hết" không tự quên một phần.
    private const MAX_DISMISSALS = self::CANDIDATE_LIMIT;

    /**
     * @param  Builder<Conversation>  $visibleConversations  hội thoại người xem được thấy trong danh sách
     * @return Collection<int, Conversation> đợi lâu nhất trước
     */
    public function in(Builder $visibleConversations, User $viewer): Collection
    {
        return $this->allIn($visibleConversations, $viewer)->take(self::MAX_RESULTS)->values();
    }

    /** @param  Builder<Conversation>  $visibleConversations */
    public function dismissAll(Builder $visibleConversations, User $viewer): void
    {
        $dismissals = $this->dismissalsOf($viewer);
        foreach ($this->allIn($visibleConversations, $viewer) as $conversation) {
            unset($dismissals[$conversation->id]);
            $dismissals[$conversation->id] = $conversation->last_chat_message_id;
        }

        $this->saveDismissals($viewer, $dismissals);
    }

    /**
     * @param  Builder<Conversation>  $visibleConversations
     * @return Collection<int, Conversation> đợi lâu nhất trước
     */
    private function allIn(Builder $visibleConversations, User $viewer): Collection
    {
        $candidates = $visibleConversations
            ->whereNull('thread_conversation_id')
            ->where('last_activity_at', '>=', now()->subDays(self::LOOKBACK_DAYS))
            ->whereDoesntHave('contact', fn (Builder $contact) => $contact->where('blocked', true))
            ->addSelect(['last_chat_message_id' => self::chatMessagesNewestFirst()->select('messages.id')->whereColumn('messages.conversation_id', 'conversations.id')->limit(1)])
            ->with('inbox.channel')
            ->orderByDesc('last_activity_at')
            ->limit(self::CANDIDATE_LIMIT)
            ->get();

        $awaitedMessages = Message::query()
            ->whereIn('id', $candidates->pluck('last_chat_message_id')->filter())
            ->where('message_type', Message::TYPE_OUTGOING)
            ->where('platform_sent_at', '<=', now()->subHours(self::MIN_WAIT_HOURS))
            ->with('sender')
            ->get()
            ->filter(fn (Message $message) => $message->isHumanResponse() && AsksForReply::in($message->content))
            ->keyBy('id');

        $dismissals = $this->dismissalsOf($viewer);

        return $candidates
            ->filter(fn (Conversation $conversation) => $awaitedMessages->has($conversation->last_chat_message_id)
                && ($dismissals[$conversation->id] ?? null) !== $conversation->last_chat_message_id
                && ! $this->isGroup($conversation))
            ->sortBy(fn (Conversation $conversation) => $awaitedMessages[$conversation->last_chat_message_id]->platform_sent_at)
            ->values();
    }

    public function dismiss(Conversation $conversation, User $viewer): void
    {
        $awaitedMessageId = self::chatMessagesNewestFirst()->where('messages.conversation_id', $conversation->id)->value('messages.id');
        if ($awaitedMessageId === null) {
            return;
        }

        $dismissals = $this->dismissalsOf($viewer);
        unset($dismissals[$conversation->id]);
        $dismissals[$conversation->id] = $awaitedMessageId;

        $this->saveDismissals($viewer, $dismissals);
    }

    /** @param  array<int, int>  $dismissals */
    private function saveDismissals(User $viewer, array $dismissals): void
    {
        $viewer->ui_settings = array_merge($viewer->ui_settings ?? [], [
            self::UI_SETTINGS_KEY => array_slice($dismissals, -self::MAX_DISMISSALS, null, true),
        ]);
        $viewer->save();
    }

    /** @return array<int, int> id hội thoại => id tin đang đợi lúc bỏ */
    private function dismissalsOf(User $viewer): array
    {
        $stored = data_get($viewer->ui_settings, self::UI_SETTINGS_KEY);

        return is_array($stored) ? array_map('intval', $stored) : [];
    }

    // Tin chat cuối (bỏ hoạt động hệ thống và ghi chú riêng) quyết định ai đang đợi ai; xếp theo
    // giờ gửi trên nền tảng như dòng xem trước của danh sách.
    /** @return Builder<Message> */
    private static function chatMessagesNewestFirst(): Builder
    {
        return Message::query()
            ->where('messages.private', false)
            ->whereIn('messages.message_type', [Message::TYPE_INCOMING, Message::TYPE_OUTGOING])
            ->orderByDesc('messages.platform_sent_at')
            ->orderByDesc('messages.id');
    }

    private function isGroup(Conversation $conversation): bool
    {
        return ChannelActionRegistry::groupMembersFor($conversation->inbox)?->isGroup($conversation) === true;
    }
}
