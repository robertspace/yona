<?php

namespace App\Services\Conversations;

use App\Events\DomainEvent;
use App\Events\EventType;
use App\Models\Conversation;
use Carbon\CarbonInterface;

/**
 * Chỗ DUY NHẤT ghi mốc "đã xem" của chủ hộp thư trên một hội thoại (`agent_last_seen_at`, và
 * `assignee_last_seen_at` khi là người được giao). Ghi thẳng bằng update không hook nên không bắn
 * conversation.updated; giao diện chỉ cần biết số chưa đọc đổi.
 */
final class ConversationSeenMark
{
    private const UNREAD_COUNTS_FEATURE = 'conversation_unread_counts';

    public function write(Conversation $conversation, ?CarbonInterface $seenAt, bool $updateAssignee): void
    {
        $columns = ['agent_last_seen_at' => $seenAt];

        if ($updateAssignee) {
            $columns['assignee_last_seen_at'] = $seenAt;
        }

        $conversation->newModelQuery()->whereKey($conversation->id)->toBase()->update($columns);

        foreach ($columns as $column => $value) {
            $conversation->setAttribute($column, $value);
            $conversation->syncOriginalAttribute($column);
        }

        $this->notifyUnreadCountChanged($conversation);
    }

    // Không có tầng cache Redis nên bắn thẳng khi mốc đã xem vừa đổi.
    private function notifyUnreadCountChanged(Conversation $conversation): void
    {
        if (! $conversation->account->featureEnabled(self::UNREAD_COUNTS_FEATURE)) {
            return;
        }

        DomainEvent::dispatch(EventType::CONVERSATION_UNREAD_COUNT_CHANGED, ['conversation' => $conversation]);
    }
}
