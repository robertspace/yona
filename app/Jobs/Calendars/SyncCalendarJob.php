<?php

namespace App\Jobs\Calendars;

use App\Jobs\ApplicationJob;
use App\Models\Calendar;
use App\Services\Calendars\CalendarProviderException;
use App\Services\Calendars\CalendarSync;
use App\Services\Calendars\CalendarWatches;
use Illuminate\Contracts\Queue\ShouldBeUniqueUntilProcessing;
use Illuminate\Support\Facades\Log;

// Đồng bộ một lịch đang hiện rồi giữ kênh báo thay đổi của nó còn sống. Webhook dồn dập
// chỉ giữ một job chờ; job đọc thay đổi lúc chạy nên luôn lấy bản mới nhất.
final class SyncCalendarJob extends ApplicationJob implements ShouldBeUniqueUntilProcessing
{
    public int $uniqueFor = 600;

    public function __construct(public readonly int $calendarId) {}

    public function uniqueId(): string
    {
        return (string) $this->calendarId;
    }

    public function handle(CalendarSync $sync, CalendarWatches $watches): void
    {
        $calendar = Calendar::query()->with('calendarAccount')->find($this->calendarId);

        if ($calendar === null || ! $calendar->is_visible || $calendar->calendarAccount->needsReauthorization()) {
            return;
        }

        try {
            $sync->sync($calendar);
            $watches->ensure($calendar->refresh());
        } catch (CalendarProviderException $exception) {
            Log::warning("[CALENDAR SYNC] lịch {$calendar->id} đồng bộ thất bại: {$exception->getMessage()}");
        }
    }
}
