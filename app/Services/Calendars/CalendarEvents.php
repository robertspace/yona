<?php

namespace App\Services\Calendars;

use App\Models\Account;
use App\Models\CalendarEvent;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

/** Sự kiện của các lịch đã nối mà người dùng đang cho hiện. */
final class CalendarEvents
{
    /**
     * Sự kiện chạm vào khoảng [from, to): kéo dài qua khoảng cũng tính.
     *
     * @return Collection<int, CalendarEvent>
     */
    public function find(Account $account, User $user, int $eventId): CalendarEvent
    {
        return $this->ofUser($account, $user, visibleOnly: false)->with('calendar.calendarAccount')->findOrFail($eventId);
    }

    public function between(Account $account, User $user, CarbonInterface $from, CarbonInterface $to): Collection
    {
        return $this->ofUser($account, $user, visibleOnly: true)
            ->with('calendar.calendarAccount')
            ->where('ends_at', '>', $from)
            ->where('starts_at', '<', $to)
            ->orderBy('starts_at')
            ->orderBy('id')
            ->get();
    }

    /** @return Builder<CalendarEvent> */
    private function ofUser(Account $account, User $user, bool $visibleOnly): Builder
    {
        return CalendarEvent::query()->whereHas('calendar', fn ($calendar) => $calendar
            ->when($visibleOnly, fn ($visible) => $visible->where('is_visible', true))
            ->whereHas('calendarAccount', fn ($calendarAccount) => $calendarAccount->where('account_id', $account->id)->where('user_id', $user->id)));
    }
}
