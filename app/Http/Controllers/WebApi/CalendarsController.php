<?php

namespace App\Http\Controllers\WebApi;

use App\Http\Controllers\Controller;
use App\Http\Resources\CalendarResource;
use App\Models\Account;
use App\Services\Calendars\CalendarAccounts;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

// Tuỳ chỉnh của người dùng trên từng lịch đã nối: bật/tắt hiện, màu.
class CalendarsController extends Controller
{
    public function __construct(private readonly CalendarAccounts $calendarAccounts) {}

    public function update(Request $request, Account $account, int $calendarId): JsonResponse
    {
        $validated = $request->validate([
            'is_visible' => ['sometimes', 'boolean'],
            'color' => ['sometimes', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
        ]);

        $calendar = $this->calendarAccounts->findCalendar($account, $request->user(), $calendarId);

        return response()->json(CalendarResource::make($this->calendarAccounts->updateCalendar($calendar, $validated))->resolve());
    }
}
