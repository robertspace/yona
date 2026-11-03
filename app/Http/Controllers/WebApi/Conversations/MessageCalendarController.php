<?php

namespace App\Http\Controllers\WebApi\Conversations;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Services\Messages\ConversationCalendar;
use DateTimeZone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

// Lịch trò chuyện: các ngày có tin của hội thoại đang mở, theo múi giờ trình duyệt.
class MessageCalendarController extends Controller
{
    private const FALLBACK_TIME_ZONE = 'UTC';

    public function __construct(private readonly ConversationCalendar $calendar) {}

    public function index(Request $request, Account $account, int $conversationId): JsonResponse
    {
        $conversation = $this->fetchConversationForUser($request, $account, $conversationId);

        return response()->json([
            'payload' => ['days' => $this->calendar->activeDays($conversation, $this->timeZoneOf($request))],
        ]);
    }

    // Kể cả tên cũ như `Asia/Saigon` mà nhiều trình duyệt vẫn báo.
    private function timeZoneOf(Request $request): string
    {
        $requested = (string) $request->query('time_zone', '');

        return in_array($requested, DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC), true) ? $requested : self::FALLBACK_TIME_ZONE;
    }
}
