<?php

namespace App\Services\Calendars;

use Carbon\CarbonInterface;

/** Sửa quy tắc lặp RFC 5545 (dòng RRULE) khi tách hoặc cắt một chuỗi sự kiện lặp. */
final class RecurrenceRule
{
    /**
     * Chuỗi dừng ngay trước lần `$before`: RRULE có UNTIL là mốc ngay trước đó, bỏ COUNT.
     *
     * @param  list<string>  $lines
     * @return list<string>
     */
    public static function endBefore(array $lines, CarbonInterface $before, bool $allDay): array
    {
        $until = $allDay
            ? $before->copy()->subDay()->format('Ymd')
            : $before->copy()->subSecond()->utc()->format('Ymd\THis\Z');

        return array_map(
            fn (string $line) => self::isRule($line) ? self::withParts($line, ['UNTIL' => $until], ['COUNT']) : $line,
            $lines,
        );
    }

    /**
     * Quy tắc cho chuỗi mới tách ra từ một lần giữa chừng: giữ nhịp lặp và mốc dừng UNTIL; chuỗi
     * đếm số lần (COUNT) thì chuỗi mới chỉ còn số lần chưa diễn ra. Ngày loại trừ của chuỗi cũ bỏ đi.
     *
     * @param  list<string>  $lines
     * @return list<string>
     */
    public static function continuation(array $lines, int $remainingOccurrences): array
    {
        return array_values(array_map(
            fn (string $line) => str_contains(strtoupper($line), 'COUNT=')
                ? self::withParts($line, ['COUNT' => (string) max(1, $remainingOccurrences)], [])
                : $line,
            array_filter($lines, self::isRule(...)),
        ));
    }

    private static function isRule(string $line): bool
    {
        return str_starts_with(strtoupper($line), 'RRULE:');
    }

    /**
     * @param  array<string, string>  $set
     * @param  list<string>  $remove
     */
    private static function withParts(string $line, array $set, array $remove): string
    {
        $parts = [];

        foreach (explode(';', substr($line, strlen('RRULE:'))) as $part) {
            [$key, $value] = array_pad(explode('=', $part, 2), 2, '');
            $parts[strtoupper($key)] = $value;
        }

        foreach ([...$remove, ...array_keys($set)] as $key) {
            unset($parts[$key]);
        }

        $parts = [...$parts, ...$set];

        return 'RRULE:'.implode(';', array_map(fn (string $key, string $value) => "{$key}={$value}", array_keys($parts), $parts));
    }
}
