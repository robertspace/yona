<?php

namespace App\Jobs\Conversations;

use App\Jobs\ApplicationJob;
use App\Models\Conversation;
use App\Services\Conversations\ConversationReminders;

// Gốc do TriggerScheduledItemsJob gọi mỗi 5 phút (config/schedule.yml) —
// ở đây đăng ký thẳng trong routes/console.php cùng cron.
class ReopenSnoozedConversationsJob extends ApplicationJob
{
    public const BATCH_SIZE = 100;

    public function __construct()
    {
        $this->onQueue('low');
    }

    public function handle(ConversationReminders $reminders): void
    {
        Conversation::query()
            ->where('status', Conversation::STATUS_SNOOZED)
            ->whereBetween('snoozed_until', [now()->subDays(3), now()])
            ->with(['account', 'assignee'])
            ->chunkById(self::BATCH_SIZE, function ($conversations) use ($reminders) {
                $conversations->each(fn (Conversation $conversation) => $reminders->remind($conversation));
            });
    }
}
