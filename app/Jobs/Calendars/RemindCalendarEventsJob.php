<?php

namespace App\Jobs\Calendars;

use App\Jobs\ApplicationJob;
use App\Models\CalendarEvent;
use App\Services\Calendars\EventReminders;

// Mỗi phút: báo các sự kiện lịch ngoài vừa tới giờ nhắc.
final class RemindCalendarEventsJob extends ApplicationJob
{
    public function __construct()
    {
        $this->onQueue('low');
    }

    public function handle(EventReminders $reminders): void
    {
        $reminders->due(now())->each(fn (CalendarEvent $event) => $reminders->remind($event));
    }
}
