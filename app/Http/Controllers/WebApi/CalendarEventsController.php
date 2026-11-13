<?php

namespace App\Http\Controllers\WebApi;

use App\Http\Controllers\Controller;
use App\Http\Resources\CalendarEventResource;
use App\Models\Account;
use App\Services\Calendars\CalendarEvents;
use App\Services\Notebook\Notebook;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

// Sự kiện của các lịch đã nối theo khoảng ngày đang xem trên trang Lịch.
class CalendarEventsController extends Controller
{
    public function __construct(private readonly CalendarEvents $events) {}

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
}
