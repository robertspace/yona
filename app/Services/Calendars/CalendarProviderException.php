<?php

namespace App\Services\Calendars;

use RuntimeException;
use Throwable;

/** Lỗi khi gọi nhà cung cấp lịch; `revoked` = quyền đã mất, người dùng phải kết nối lại. */
final class CalendarProviderException extends RuntimeException
{
    public function __construct(string $message, public readonly bool $revoked = false, ?Throwable $previous = null)
    {
        parent::__construct($message, 0, $previous);
    }
}
