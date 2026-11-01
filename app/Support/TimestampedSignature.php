<?php

namespace App\Support;

/**
 * Chữ ký HMAC-SHA256 trên "<timestamp>.<body thô>", dạng `sha256=<hex>`. Một chỗ cho cả
 * webhook Yona gửi đi lẫn request ký nhận vào, để hai phía không lệch công thức.
 */
final class TimestampedSignature
{
    public const MAX_CLOCK_SKEW_SECONDS = 300;

    public static function sign(string $secret, string $timestamp, string $body): string
    {
        return 'sha256='.hash_hmac('sha256', "{$timestamp}.{$body}", $secret);
    }

    public static function verify(string $secret, ?string $timestamp, string $body, ?string $signature): bool
    {
        if ($secret === '' || $signature === null || $timestamp === null || ! ctype_digit($timestamp)) {
            return false;
        }

        if (abs(now()->getTimestamp() - (int) $timestamp) > self::MAX_CLOCK_SKEW_SECONDS) {
            return false;
        }

        return hash_equals(self::sign($secret, $timestamp, $body), $signature);
    }
}
