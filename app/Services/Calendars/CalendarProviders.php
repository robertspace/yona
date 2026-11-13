<?php

namespace App\Services\Calendars;

use App\Models\CalendarAccount;
use App\Services\Calendars\Google\GoogleCalendarProvider;

/** Sổ đăng ký nhà cung cấp lịch — thêm nhà cung cấp = thêm một dòng. */
final class CalendarProviders
{
    /** @var list<class-string<CalendarProvider>> */
    private const PROVIDERS = [
        GoogleCalendarProvider::class,
    ];

    public static function find(string $key): ?CalendarProvider
    {
        foreach (self::all() as $provider) {
            if ($provider->key() === $key) {
                return $provider;
            }
        }

        return null;
    }

    public static function forAccount(CalendarAccount $calendarAccount): ?CalendarProvider
    {
        return self::find($calendarAccount->provider);
    }

    /** @return list<CalendarProvider> */
    public static function available(): array
    {
        return array_values(array_filter(self::all(), fn (CalendarProvider $provider) => $provider->available()));
    }

    /** @return list<CalendarProvider> */
    private static function all(): array
    {
        return array_map(fn (string $class) => app($class), self::PROVIDERS);
    }
}
