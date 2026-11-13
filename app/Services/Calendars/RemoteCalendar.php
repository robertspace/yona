<?php

namespace App\Services\Calendars;

/** Một lịch đọc từ nhà cung cấp; `accessRole` là một trong Calendar::ROLE_*. */
final class RemoteCalendar
{
    public function __construct(
        public readonly string $externalId,
        public readonly string $name,
        public readonly ?string $timezone,
        public readonly ?string $color,
        public readonly string $accessRole,
        public readonly bool $isPrimary,
        public readonly bool $shownByDefault,
    ) {}
}
