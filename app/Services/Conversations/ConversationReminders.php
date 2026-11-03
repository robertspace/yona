<?php

namespace App\Services\Conversations;

use App\Builders\NotificationBuilder;
use App\Models\Conversation;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * "Nhắc tôi sau": hội thoại hẹn tới một mốc giờ (trạng thái snoozed có `snoozed_until`)
 * rời hộp thư, tới giờ thì quay lại đầu danh sách và báo người đang lo hội thoại đó.
 * Tin mới của người kia tới trước giờ hẹn vẫn đưa hội thoại về sớm (`reopenForNewMessage`).
 */
class ConversationReminders
{
    public const NOTIFICATION_TYPE = 'conversation_reminder';

    public const MAX_RESULTS = 50;

    /**
     * @param  Builder<Conversation>  $visibleConversations  hội thoại người xem được thấy trong danh sách
     * @return Collection<int, Conversation> sắp tới giờ trước
     */
    public function in(Builder $visibleConversations): Collection
    {
        return $visibleConversations
            ->where('status', Conversation::STATUS_SNOOZED)
            ->whereNotNull('snoozed_until')
            ->with('inbox.channel')
            ->orderBy('snoozed_until')
            ->limit(self::MAX_RESULTS)
            ->get();
    }

    // Mở lại là mốc hoạt động thành giờ nhắc (Conversation::saving), nên hội thoại nổi lên đầu như vừa có tin.
    public function remind(Conversation $conversation): void
    {
        $conversation->update(['status' => Conversation::STATUS_OPEN]);

        $recipient = $conversation->assignee ?? $conversation->account->owner();

        if ($recipient !== null) {
            (new NotificationBuilder(self::NOTIFICATION_TYPE, $recipient, $conversation->account, $conversation))->perform();
        }
    }
}
