<?php

namespace App\Services\Calendars;

/** Tài khoản lịch vừa được người dùng cấp quyền, trước khi lưu vào Yona. */
final class RemoteCalendarAccount
{
    /** @param  array<string, mixed>  $credentials  dữ liệu riêng của driver */
    public function __construct(
        public readonly string $externalId,
        public readonly string $email,
        public readonly ?string $displayName,
        public readonly array $credentials,
    ) {}
}
