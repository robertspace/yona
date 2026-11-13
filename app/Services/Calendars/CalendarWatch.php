<?php

namespace App\Services\Calendars;

use Carbon\CarbonImmutable;

/** Kênh nhận báo thay đổi nhà cung cấp vừa mở cho một lịch. */
final class CalendarWatch
{
    public function __construct(
        public readonly string $channelId,
        public readonly string $resourceId,
        public readonly CarbonImmutable $expiresAt,
    ) {}
}
