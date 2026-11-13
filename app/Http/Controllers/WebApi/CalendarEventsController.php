<?php

namespace App\Http\Controllers\WebApi;

use App\Http\Controllers\Controller;
use App\Http\Requests\Calendars\CalendarEventRequest;
use App\Http\Resources\CalendarEventResource;
use App\Models\Account;
use App\Models\Calendar;
use App\Services\Calendars\CalendarAccounts;
use App\Services\Calendars\CalendarEventConflict;
use App\Services\Calendars\CalendarEvents;
use App\Services\Calendars\CalendarEventWriter;
use App\Services\Calendars\CalendarProviderException;
use App\Services\Notebook\Notebook;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;

// Sự kiện của các lịch đã nối: xem theo khoảng ngày, tạo, sửa, xoá, trả lời lời mời.
// Lỗi phía nhà cung cấp trả mã lỗi ổn định (`error`) để giao diện báo đúng câu.
class CalendarEventsController extends Controller
{
    public function __construct(
        private readonly CalendarEvents $events,
        private readonly CalendarEventWriter $writer,
        private readonly CalendarAccounts $calendarAccounts,
    ) {}

    public function index(Request $request, Account $account): JsonResponse
    {
        $range = $request->validate([
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after:from'],
        ]);
        $from = Carbon::parse($range['from'])->setTimezone(config('app.timezone'));
        $to = Carbon::parse($range['to'])->setTimezone(config('app.timezone'));
        abort_if($from->diffInDays($to) > Notebook::MAX_RANGE_DAYS, 422, 'Range too long');

        return response()->json([
            'payload' => CalendarEventResource::collection($this->events->between($account, $request->user(), $from, $to))->resolve(),
        ]);
    }

    // Kèm quy tắc lặp của cả chuỗi để hộp sửa hiện đúng "Lặp lại".
    public function show(Request $request, Account $account, int $eventId): JsonResponse
    {
        $event = $this->events->find($account, $request->user(), $eventId);

        return $this->guarded(fn () => response()->json([
            ...CalendarEventResource::make($event)->resolve(),
            'recurrence' => $this->writer->recurrenceOf($event),
        ]));
    }

    public function store(CalendarEventRequest $request, Account $account): JsonResponse
    {
        $calendar = $this->writableCalendar($request, $account);

        return $this->guarded(function () use ($request, $calendar) {
            $this->writer->create($calendar, $request->draft($calendar), $request->notifiesGuests());

            return response()->json(null, 201);
        });
    }

    public function update(CalendarEventRequest $request, Account $account, int $eventId): JsonResponse
    {
        $event = $this->events->find($account, $request->user(), $eventId);
        abort_unless($event->editable(), 403);
        $target = $this->writableCalendar($request, $account);

        return $this->guarded(function () use ($request, $event, $target) {
            $this->writer->update($event, $request->draft($event->calendar, $event), $request->scope(), $request->notifiesGuests(), $target);

            return response()->json(null, 204);
        });
    }

    public function destroy(Request $request, Account $account, int $eventId): JsonResponse
    {
        $options = $request->validate([
            'scope' => [Rule::in(CalendarEventWriter::SCOPES)],
            'notify_guests' => ['boolean'],
        ]);
        $event = $this->events->find($account, $request->user(), $eventId);
        abort_unless($event->editable(), 403);

        return $this->guarded(function () use ($event, $options, $request) {
            $this->writer->delete($event, $options['scope'] ?? CalendarEventWriter::SCOPE_THIS, $request->boolean('notify_guests'));

            return response()->json(null, 204);
        });
    }

    public function respond(Request $request, Account $account, int $eventId): JsonResponse
    {
        $validated = $request->validate(['response' => ['required', Rule::in(CalendarEventWriter::RESPONSES)]]);
        $event = $this->events->find($account, $request->user(), $eventId);
        abort_unless($event->canRespond(), 403);

        return $this->guarded(function () use ($event, $validated) {
            $this->writer->respond($event, $validated['response']);

            return response()->json(null, 204);
        });
    }

    // Xong/bỏ xong là của riêng người dùng ở Yona, làm được với mọi sự kiện mình thấy (kể cả lịch chỉ xem).
    public function complete(Request $request, Account $account, int $eventId): JsonResponse
    {
        $validated = $request->validate(['completed' => ['required', 'boolean']]);
        $event = $this->events->setCompleted($this->events->find($account, $request->user(), $eventId), (bool) $validated['completed']);

        return response()->json(CalendarEventResource::make($event)->resolve());
    }

    private function writableCalendar(Request $request, Account $account): Calendar
    {
        $calendar = $this->calendarAccounts->findCalendar($account, $request->user(), $request->integer('calendar_id'));
        abort_unless($calendar->writable(), 403);

        return $calendar;
    }

    /** @param  Closure(): JsonResponse  $action */
    private function guarded(Closure $action): JsonResponse
    {
        try {
            return $action();
        } catch (CalendarEventConflict) {
            return response()->json(['error' => 'conflict'], 409);
        } catch (CalendarProviderException $exception) {
            Log::warning("[CALENDAR WRITE] {$exception->getMessage()}");

            return response()->json(['error' => $exception->revoked ? 'reauth' : 'provider'], $exception->revoked ? 409 : 502);
        }
    }
}
