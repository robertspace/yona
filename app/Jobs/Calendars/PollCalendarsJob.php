<?php

namespace App\Jobs\Calendars;

use App\Jobs\ApplicationJob;
use App\Models\CalendarAccount;
use App\Services\Calendars\CalendarAccounts;
use App\Services\Calendars\CalendarProviderException;
use App\Services\Calendars\CalendarWatches;
use Illuminate\Support\Facades\Log;

// Lượt quét định kỳ mọi tài khoản lịch còn quyền: đọc lại danh sách lịch, đồng bộ lịch đang
// hiện (bù khi webhook lỡ hoặc không có), đóng kênh báo của lịch đã tắt.
final class PollCalendarsJob extends ApplicationJob
{
    public function handle(CalendarAccounts $calendarAccounts, CalendarWatches $watches): void
    {
        CalendarAccount::query()
            ->where('status', CalendarAccount::STATUS_ACTIVE)
            ->each(function (CalendarAccount $calendarAccount) use ($calendarAccounts, $watches) {
                try {
                    $calendarAccounts->refreshCalendars($calendarAccount);
                } catch (CalendarProviderException $exception) {
                    Log::warning("[CALENDAR SYNC] tài khoản lịch {$calendarAccount->id} đọc danh sách lịch thất bại: {$exception->getMessage()}");

                    return;
                }

                foreach ($calendarAccount->calendars()->get() as $calendar) {
                    $calendar->is_visible ? SyncCalendarJob::dispatch($calendar->id) : $watches->stop($calendar);
                }
            });
    }
}
