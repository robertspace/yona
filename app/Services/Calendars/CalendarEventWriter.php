<?php

namespace App\Services\Calendars;

use App\Models\Calendar;
use App\Models\CalendarEvent;

/**
 * Ghi sự kiện từ Yona sang nhà cung cấp rồi đọc lại bản sao. Với sự kiện lặp, mỗi thao tác có
 * phạm vi: chỉ lần này, từ lần này trở đi, hay cả chuỗi. Sau mọi lệnh ghi, lịch liên quan được
 * đồng bộ ngay để bản sao (kể cả các lần lặp nhà cung cấp tự sinh) khớp với nhà cung cấp.
 */
final class CalendarEventWriter
{
    public const SCOPE_THIS = 'this';

    public const SCOPE_FOLLOWING = 'following';

    public const SCOPE_ALL = 'all';

    public const SCOPES = [self::SCOPE_THIS, self::SCOPE_FOLLOWING, self::SCOPE_ALL];

    public const RESPONSES = ['accepted', 'declined', 'tentative'];

    public function __construct(
        private readonly CalendarAccounts $calendarAccounts,
        private readonly CalendarSync $sync,
    ) {}

    /** Quy tắc lặp của chuỗi chứa sự kiện; sự kiện không lặp thì null. @throws CalendarProviderException */
    public function recurrenceOf(CalendarEvent $event): ?array
    {
        if ($event->recurring_event_id === null) {
            return $event->recurrence;
        }

        return $this->master($event)->recurrence;
    }

    /** @throws CalendarProviderException */
    public function create(Calendar $calendar, EventDraft $draft, bool $notifyGuests): void
    {
        $this->provider($calendar, fn (CalendarProvider $provider) => $provider->createEvent($calendar->calendarAccount, $calendar, $draft, $notifyGuests));
        $this->sync->sync($calendar);
    }

    /**
     * @param  Calendar|null  $target  lịch mới nếu người dùng chuyển sự kiện sang lịch khác
     *
     * @throws CalendarEventConflict
     * @throws CalendarProviderException
     */
    public function update(CalendarEvent $event, EventDraft $draft, string $scope, bool $notifyGuests, ?Calendar $target = null): void
    {
        $calendar = $event->calendar;
        $scope = $event->recurring_event_id === null ? self::SCOPE_THIS : $scope;

        try {
            match ($scope) {
                self::SCOPE_THIS => $this->provider($calendar, fn (CalendarProvider $provider) => $provider->updateEvent(
                    $calendar->calendarAccount, $calendar, $event->external_id, $draft->with(['recurrence' => $event->recurring_event_id === null ? $draft->recurrence : null]), $notifyGuests, $event->external_updated_at,
                )),
                self::SCOPE_ALL => $this->updateSeries($event, $draft, $notifyGuests),
                self::SCOPE_FOLLOWING => $this->splitSeries($event, $draft, $notifyGuests),
            };
        } finally {
            $this->sync->sync($calendar);
        }

        if ($target !== null && $target->isNot($calendar)) {
            $this->move($event->refresh(), $scope, $target, $notifyGuests);
        }
    }

    /** @throws CalendarProviderException */
    public function delete(CalendarEvent $event, string $scope, bool $notifyGuests): void
    {
        $calendar = $event->calendar;
        $scope = $event->recurring_event_id === null ? self::SCOPE_THIS : $scope;

        $this->provider($calendar, function (CalendarProvider $provider) use ($event, $calendar, $scope, $notifyGuests) {
            $master = $scope === self::SCOPE_THIS ? null : $this->master($event);

            if ($scope === self::SCOPE_THIS) {
                $provider->deleteEvent($calendar->calendarAccount, $calendar, $event->external_id, $notifyGuests);
            } elseif ($scope === self::SCOPE_ALL || $this->isFirstOccurrence($event, $master)) {
                $provider->deleteEvent($calendar->calendarAccount, $calendar, $master->externalId, $notifyGuests);
            } else {
                $provider->updateEvent($calendar->calendarAccount, $calendar, $master->externalId, $this->draftOf($master, [
                    'recurrence' => RecurrenceRule::endBefore($master->recurrence ?? [], $event->starts_at, $event->all_day),
                ]), $notifyGuests, null);
            }
        });

        $this->sync->sync($calendar);
    }

    /** @throws CalendarProviderException */
    public function respond(CalendarEvent $event, string $response): void
    {
        $calendar = $event->calendar;
        $this->provider($calendar, fn (CalendarProvider $provider) => $provider->respond($calendar->calendarAccount, $calendar, $event->external_id, $response));
        $this->sync->sync($calendar);
    }

    // Cả chuỗi: sự kiện gốc dời đúng bằng khoảng lần này vừa dời, thời lượng theo bản soạn.
    private function updateSeries(CalendarEvent $event, EventDraft $draft, bool $notifyGuests): void
    {
        $calendar = $event->calendar;
        $master = $this->master($event);
        $shift = $event->starts_at->diffInSeconds($draft->startsAt, false);
        $startsAt = $master->startsAt->addSeconds((int) $shift);

        $this->provider($calendar, fn (CalendarProvider $provider) => $provider->updateEvent($calendar->calendarAccount, $calendar, $master->externalId, $draft->with([
            'startsAt' => $startsAt,
            'endsAt' => $startsAt->addSeconds((int) $draft->startsAt->diffInSeconds($draft->endsAt)),
            'recurrence' => $draft->recurrence ?? $master->recurrence,
        ]), $notifyGuests, null));
    }

    // Từ lần này trở đi: chuỗi cũ dừng trước lần này, bản soạn thành một chuỗi mới bắt đầu từ đây.
    private function splitSeries(CalendarEvent $event, EventDraft $draft, bool $notifyGuests): void
    {
        $master = $this->master($event);

        if ($this->isFirstOccurrence($event, $master)) {
            $this->updateSeries($event, $draft, $notifyGuests);

            return;
        }

        $calendar = $event->calendar;
        $this->provider($calendar, function (CalendarProvider $provider) use ($calendar, $master, $event, $draft, $notifyGuests) {
            $provider->updateEvent($calendar->calendarAccount, $calendar, $master->externalId, $this->draftOf($master, [
                'recurrence' => RecurrenceRule::endBefore($master->recurrence ?? [], $event->starts_at, $event->all_day),
            ]), $notifyGuests, null);
            $provider->createEvent($calendar->calendarAccount, $calendar, $draft->with([
                'recurrence' => $draft->recurrence ?? RecurrenceRule::continuation($master->recurrence ?? [], $this->occurrencesFrom($event)),
            ]), $notifyGuests);
        });
    }

    // Cùng tài khoản thì nhà cung cấp chuyển thẳng; khác tài khoản thì tạo ở lịch mới rồi xoá ở lịch cũ.
    private function move(CalendarEvent $event, string $scope, Calendar $target, bool $notifyGuests): void
    {
        $calendar = $event->calendar;
        $externalId = $scope === self::SCOPE_THIS || $event->recurring_event_id === null ? $event->external_id : $event->recurring_event_id;

        if ($target->calendar_account_id === $calendar->calendar_account_id) {
            $this->provider($calendar, fn (CalendarProvider $provider) => $provider->moveEvent($calendar->calendarAccount, $calendar, $target, $externalId));
        } else {
            $source = $this->provider($calendar, fn (CalendarProvider $provider) => $provider->event($calendar->calendarAccount, $calendar, $externalId));
            $this->provider($target, fn (CalendarProvider $provider) => $provider->createEvent($target->calendarAccount, $target, $this->draftOf($source, []), $notifyGuests));
            $this->provider($calendar, fn (CalendarProvider $provider) => $provider->deleteEvent($calendar->calendarAccount, $calendar, $externalId, $notifyGuests));
        }

        $this->sync->sync($calendar);
        $this->sync->sync($target);
    }

    private function master(CalendarEvent $event): RemoteEvent
    {
        $calendar = $event->calendar;

        return $this->provider($calendar, fn (CalendarProvider $provider) => $provider->event($calendar->calendarAccount, $calendar, $event->recurring_event_id ?? $event->external_id));
    }

    // Số lần của chuỗi từ lần này trở đi, đếm trên bản sao (chuỗi có COUNT luôn hữu hạn nên đã đọc đủ).
    private function occurrencesFrom(CalendarEvent $event): int
    {
        return CalendarEvent::query()
            ->where('calendar_id', $event->calendar_id)
            ->where('recurring_event_id', $event->recurring_event_id)
            ->where('starts_at', '>=', $event->starts_at)
            ->count();
    }

    private function isFirstOccurrence(CalendarEvent $event, RemoteEvent $master): bool
    {
        return $event->starts_at->lte($master->startsAt);
    }

    /**
     * Bản soạn giữ nguyên mọi trường của một sự kiện đang có, chỉ thay `$changes`.
     *
     * @param  array<string, mixed>  $changes
     */
    private function draftOf(RemoteEvent $remote, array $changes): EventDraft
    {
        return (new EventDraft(
            title: $remote->title,
            description: $remote->description,
            location: $remote->location,
            startsAt: $remote->startsAt,
            endsAt: $remote->endsAt,
            allDay: $remote->allDay,
            timezone: $remote->timezone ?? (string) config('app.timezone'),
            color: $remote->color,
            attendees: array_map(fn (array $attendee) => ['email' => $attendee['email'], 'response' => $attendee['response']], $remote->attendees),
            reminders: $remote->reminders,
            recurrence: $remote->recurrence,
            withMeeting: null,
        ))->with($changes);
    }

    /**
     * @template TResult
     *
     * @param  callable(CalendarProvider): TResult  $operation
     * @return TResult
     */
    private function provider(Calendar $calendar, callable $operation): mixed
    {
        return $this->calendarAccounts->call($calendar->calendarAccount, $operation);
    }
}
