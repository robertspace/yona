<?php

namespace App\Services\Calendars;

use App\Models\CalendarAccount;
use App\Models\CalendarEvent;
use App\Models\Notification;
use App\Services\Notebook\NoteReminders;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * Nhắc sự kiện của các lịch đã nối qua thông báo Yona (cùng kiểu "Lịch: tới hạn" với ghi chú), theo
 * số phút nhắc của sự kiện; nhiều mốc nhắc thì nhắc ở mốc sớm nhất. Sự kiện cả ngày nhắc buổi sáng
 * như ghi chú cả ngày. Sự kiện bị dời sang giờ mới thì mốc nhắc mới đến sau lần nhắc cũ nên được nhắc lại.
 */
final class EventReminders
{
    // Google cho nhắc trước tối đa bốn tuần.
    private const MAX_LEAD_MINUTES = 4 * 7 * 24 * 60;

    /** @return Collection<int, CalendarEvent> */
    public function due(CarbonInterface $now): Collection
    {
        return CalendarEvent::query()
            ->with('calendar.calendarAccount.user')
            ->whereHas('calendar', fn ($calendar) => $calendar
                ->where('is_visible', true)
                ->whereHas('calendarAccount', fn ($account) => $account->where('status', CalendarAccount::STATUS_ACTIVE)))
            ->where('starts_at', '>', $now->copy()->subHours(NoteReminders::STALE_AFTER_HOURS))
            ->where('starts_at', '<=', $now->copy()->addMinutes(self::MAX_LEAD_MINUTES))
            ->whereNull('completed_at')
            ->where(fn ($response) => $response->whereNull('self_response')->orWhere('self_response', '!=', 'declined'))
            ->get()
            ->filter(fn (CalendarEvent $event) => $this->isDue($event, $now))
            ->values();
    }

    public function remind(CalendarEvent $event): void
    {
        $event->forceFill(['reminded_at' => now()])->saveQuietly();
        $calendarAccount = $event->calendar->calendarAccount;

        $calendarAccount->user?->notifications()->create([
            'notification_type' => Notification::typeValue(NoteReminders::NOTIFICATION_TYPE),
            'account_id' => $calendarAccount->account_id,
            'primary_actor_type' => $event->getMorphClass(),
            'primary_actor_id' => $event->id,
        ]);
    }

    private function isDue(CalendarEvent $event, CarbonInterface $now): bool
    {
        $moment = $this->reminderMoment($event);

        return $moment !== null
            && $moment->lte($now)
            && $moment->gt($now->copy()->subHours(NoteReminders::STALE_AFTER_HOURS))
            && ($event->reminded_at === null || $event->reminded_at->lt($moment));
    }

    private function reminderMoment(CalendarEvent $event): ?CarbonInterface
    {
        $minutes = $event->reminders['minutes'] ?? [];

        if ($minutes === []) {
            return null;
        }

        return $event->all_day
            ? $event->starts_at->copy()->addHours(NoteReminders::ALL_DAY_REMIND_AFTER_HOURS)
            : $event->starts_at->copy()->subMinutes(max($minutes));
    }
}
