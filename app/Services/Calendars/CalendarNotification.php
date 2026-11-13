<?php

namespace App\Services\Calendars;

/** Một lần nhà cung cấp gọi webhook báo lịch đã đổi. `handshake` = lời chào lúc mở kênh, không có thay đổi. */
final class CalendarNotification
{
    public function __construct(
        public readonly string $channelId,
        public readonly string $token,
        public readonly bool $handshake,
    ) {}
}
