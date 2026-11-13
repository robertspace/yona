<?php

namespace App\Http\Controllers\Api\Webhooks;

use App\Http\Controllers\Controller;
use App\Jobs\Calendars\SyncCalendarJob;
use App\Services\Calendars\CalendarProviders;
use App\Services\Calendars\CalendarWatches;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

// Nhà cung cấp lịch báo một lịch đã đổi (không kèm nội dung): xếp lượt đồng bộ lịch đó.
// Luôn trả 200 cho lời gọi hợp lệ để nhà cung cấp không gửi lại; kênh lạ thì bỏ qua.
class CalendarPushController extends Controller
{
    public function __invoke(Request $request, CalendarWatches $watches, string $provider): Response
    {
        $notification = CalendarProviders::find($provider)?->notification($request);

        if ($notification === null) {
            return response('', 400);
        }

        $calendar = $watches->calendarFor($notification);

        if ($calendar !== null && ! $notification->handshake) {
            SyncCalendarJob::dispatch($calendar->id);
        }

        return response('', 200);
    }
}
