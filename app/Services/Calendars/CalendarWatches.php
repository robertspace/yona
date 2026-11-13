<?php

namespace App\Services\Calendars;

use App\Models\Calendar;
use Illuminate\Support\Str;

/**
 * Kênh nhận báo thay đổi của từng lịch đang hiện. Chỉ mở được khi Yona chạy trên HTTPS công
 * khai (nhà cung cấp không gọi về localhost); không mở được thì lượt quét định kỳ thay thế.
 */
final class CalendarWatches
{
    // Kênh còn dưới một ngày thì mở kênh mới, để không có khoảng trống giữa hai kênh.
    private const RENEW_BEFORE_SECONDS = 24 * 3600;

    public function __construct(private readonly CalendarAccounts $calendarAccounts) {}

    public function available(): bool
    {
        return str_starts_with((string) config('app.url'), 'https://');
    }

    /** @throws CalendarProviderException */
    public function ensure(Calendar $calendar): void
    {
        if (! $this->available()) {
            return;
        }

        if ($calendar->watch_expires_at?->isAfter(now()->addSeconds(self::RENEW_BEFORE_SECONDS))) {
            return;
        }

        $calendarAccount = $calendar->calendarAccount;
        $channelId = (string) Str::uuid();
        $watch = $this->calendarAccounts->call($calendarAccount, fn (CalendarProvider $provider) => $provider->watch(
            $calendarAccount,
            $calendar,
            $channelId,
            $this->tokenFor($channelId),
            $this->address($provider),
        ));

        $this->stop($calendar);
        $calendar->forceFill([
            'watch_channel_id' => $watch->channelId,
            'watch_resource_id' => $watch->resourceId,
            'watch_expires_at' => $watch->expiresAt,
        ])->save();
    }

    public function stop(Calendar $calendar): void
    {
        if ($calendar->watch_channel_id === null) {
            return;
        }

        CalendarProviders::forAccount($calendar->calendarAccount)?->stopWatch($calendar->calendarAccount, $calendar);
        $calendar->forceFill(['watch_channel_id' => null, 'watch_resource_id' => null, 'watch_expires_at' => null])->save();
    }

    /** Lịch đang nghe kênh này, nếu lời gọi mang đúng token Yona đã cấp cho kênh. */
    public function calendarFor(CalendarNotification $notification): ?Calendar
    {
        if (! hash_equals($this->tokenFor($notification->channelId), $notification->token)) {
            return null;
        }

        return Calendar::query()->where('watch_channel_id', $notification->channelId)->first();
    }

    // Token suy ra từ mã kênh bằng khoá ứng dụng: kiểm được mà không phải lưu thêm bí mật.
    private function tokenFor(string $channelId): string
    {
        return hash_hmac('sha256', "calendar-watch:{$channelId}", (string) config('app.key'));
    }

    private function address(CalendarProvider $provider): string
    {
        return rtrim((string) config('app.url'), '/').route('calendar_webhooks', ['provider' => $provider->key()], false);
    }
}
