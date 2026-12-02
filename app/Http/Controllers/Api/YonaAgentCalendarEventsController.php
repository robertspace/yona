<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Calendar;
use App\Models\CalendarEvent;
use App\Services\Calendars\CalendarEventWriter;
use App\Services\Calendars\EventDraft;
use App\Services\Integrations\YonaAgent\YonaAgentClient;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Đường riêng cho Yona Agent tạo/sửa/xoá sự kiện lịch thay mặt Robert, ký cùng cặp
 * kid/secret đã dùng cho bridge agent (YonaAgentClient) — không cần secret riêng, không
 * qua AccessToken. Hiện chỉ cho account của Robert (id 5); mở rộng cho account khác thì
 * đổi allowedAccountId() thành danh sách.
 */
class YonaAgentCalendarEventsController extends Controller
{
    private const ALLOWED_ACCOUNT_ID = 5;

    public function store(Request $request, YonaAgentClient $client): JsonResponse
    {
        $this->authorize($request, $client);

        $calendar = $this->allowedCalendar((int) $request->input('calendar_id'));

        app(CalendarEventWriter::class)->create($calendar, $this->draftFrom($request), (bool) $request->boolean('notify_guests'));

        return response()->json(['ok' => true]);
    }

    public function update(Request $request, int $eventId, YonaAgentClient $client): JsonResponse
    {
        $this->authorize($request, $client);

        $event = $this->allowedEvent($eventId);
        $scope = (string) $request->input('scope', CalendarEventWriter::SCOPE_THIS);

        app(CalendarEventWriter::class)->update($event, $this->draftFrom($request), $scope, (bool) $request->boolean('notify_guests'));

        return response()->json(['ok' => true]);
    }

    public function destroy(Request $request, int $eventId, YonaAgentClient $client): JsonResponse
    {
        $this->authorize($request, $client);

        $event = $this->allowedEvent($eventId);
        $scope = (string) $request->input('scope', CalendarEventWriter::SCOPE_THIS);

        app(CalendarEventWriter::class)->delete($event, $scope, (bool) $request->boolean('notify_guests'));

        return response()->json(['ok' => true]);
    }

    private function authorize(Request $request, YonaAgentClient $client): void
    {
        $verified = $client->verifies(
            $request->header('x-agent-kid'),
            $request->header('x-agent-timestamp'),
            $request->getContent(),
            $request->header('x-agent-signature'),
        );

        abort_unless($verified, Response::HTTP_UNAUTHORIZED);
    }

    private function allowedCalendar(int $calendarId): Calendar
    {
        $calendar = Calendar::query()->with('calendarAccount')->findOrFail($calendarId);

        abort_unless($calendar->calendarAccount->account_id === self::ALLOWED_ACCOUNT_ID, Response::HTTP_FORBIDDEN);

        return $calendar;
    }

    private function allowedEvent(int $eventId): CalendarEvent
    {
        $event = CalendarEvent::query()->with('calendar.calendarAccount')->findOrFail($eventId);

        abort_unless($event->calendar->calendarAccount->account_id === self::ALLOWED_ACCOUNT_ID, Response::HTTP_FORBIDDEN);

        return $event;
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
