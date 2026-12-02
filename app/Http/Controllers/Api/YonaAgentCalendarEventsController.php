<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Calendar;
use App\Models\CalendarEvent;
use App\Services\Calendars\CalendarEventWriter;
use App\Services\Calendars\EventDraft;
use App\Support\TimestampedSignature;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Đường riêng cho Yona Agent tạo/sửa/xoá sự kiện lịch thay mặt chủ account, ký bằng
 * HMAC-SHA256 cùng công thức với `TimestampedSignature` (không qua AccessToken). Chỉ cho
 * những account đã khai trong `services.yona_agent.calendar_account_ids`.
 */
class YonaAgentCalendarEventsController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $this->authorize($request);

        $calendar = $this->allowedCalendar((int) $request->input('calendar_id'));

        $writer = app(CalendarEventWriter::class);
        $writer->create($calendar, $this->draftFrom($request), (bool) $request->boolean('notify_guests'));

        return response()->json(['ok' => true]);
    }

    public function update(Request $request, int $eventId): JsonResponse
    {
        $this->authorize($request);

        $event = $this->allowedEvent($eventId);
        $writer = app(CalendarEventWriter::class);
        $scope = (string) $request->input('scope', CalendarEventWriter::SCOPE_THIS);

        $writer->update($event, $this->draftFrom($request), $scope, (bool) $request->boolean('notify_guests'));

        return response()->json(['ok' => true]);
    }

    public function destroy(Request $request, int $eventId): JsonResponse
    {
        $this->authorize($request);

        $event = $this->allowedEvent($eventId);
        $scope = (string) $request->input('scope', CalendarEventWriter::SCOPE_THIS);

        app(CalendarEventWriter::class)->delete($event, $scope, (bool) $request->boolean('notify_guests'));

        return response()->json(['ok' => true]);
    }

    private function authorize(Request $request): void
    {
        $secret = (string) config('services.yona_agent.calendar_secret');

        $verified = $secret !== '' && TimestampedSignature::verify(
            $secret,
            $request->header('x-agent-timestamp'),
            $request->getContent(),
            $request->header('x-agent-signature'),
        );

        abort_unless($verified, Response::HTTP_UNAUTHORIZED);
    }

    private function allowedCalendar(int $calendarId): Calendar
    {
        $calendar = Calendar::query()->with('calendarAccount')->findOrFail($calendarId);

        abort_unless($this->accountAllowed($calendar->calendarAccount->account_id), Response::HTTP_FORBIDDEN);

        return $calendar;
    }

    private function allowedEvent(int $eventId): CalendarEvent
    {
        $event = CalendarEvent::query()->with('calendar.calendarAccount')->findOrFail($eventId);

        abort_unless($this->accountAllowed($event->calendar->calendarAccount->account_id), Response::HTTP_FORBIDDEN);

        return $event;
    }

    private function accountAllowed(int $accountId): bool
    {
        return in_array($accountId, (array) config('services.yona_agent.calendar_account_ids', []), true);
    }

    private function draftFrom(Request $request): EventDraft
    {
        return new EventDraft(
            title: trim((string) $request->input('title', '')),
            description: $request->input('description'),
            location: $request->input('location'),
            startsAt: CarbonImmutable::parse((string) $request->input('starts_at')),
            endsAt: CarbonImmutable::parse((string) $request->input('ends_at')),
            allDay: (bool) $request->boolean('all_day'),
            timezone: (string) $request->input('timezone', config('app.timezone')),
            color: $request->input('color'),
            attendees: EventDraft::attendeesFrom((array) $request->input('attendees', []), []),
            reminders: $request->input('reminders', ['use_default' => true, 'minutes' => []]),
            recurrence: $request->input('recurrence'),
            withMeeting: $request->has('with_meeting') ? $request->boolean('with_meeting') : null,
        );
    }
}
