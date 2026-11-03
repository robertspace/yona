<?php

namespace App\Support\Notifications;

use App\Models\User;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use DateTimeZone;
use Illuminate\Validation\Rule;

/**
 * Lúc người dùng không muốn bị gọi: tạm dừng tới một thời điểm, hoặc giờ yên lặng lặp lại mỗi ngày
 * theo múi giờ của họ. Lưu ở `users.ui_settings.do_not_disturb`. Trong lúc đó Yona không đẩy thông báo
 * ra máy, không gửi email báo tin; thông báo vẫn vào chuông và tin vẫn vào hộp thư. Giao diện đọc cùng
 * dữ liệu ở resources/js/dashboard/notifications/doNotDisturb.ts để tắt âm báo trong trang.
 */
final class DoNotDisturb
{
    public const UI_SETTINGS_KEY = 'do_not_disturb';

    private const CLOCK_FORMAT = '/^([01]\d|2[0-3]):[0-5]\d$/';

    /** Luật kiểm cho `ui_settings.do_not_disturb` trong request cập nhật hồ sơ. */
    public static function rules(): array
    {
        $field = 'ui_settings.'.self::UI_SETTINGS_KEY;
        $quietHours = "{$field}.quiet_hours";

        return [
            $field => ['sometimes', 'array:paused_until,quiet_hours'],
            "{$field}.paused_until" => ['nullable', 'date'],
            $quietHours => ['nullable', 'array:enabled,start,end,time_zone'],
            "{$quietHours}.enabled" => ["required_with:{$quietHours}", 'boolean'],
            "{$quietHours}.start" => ["required_with:{$quietHours}", 'regex:'.self::CLOCK_FORMAT],
            "{$quietHours}.end" => ["required_with:{$quietHours}", 'regex:'.self::CLOCK_FORMAT, "different:{$quietHours}.start"],
            // ALL_WITH_BC: trình duyệt còn báo tên cũ như Asia/Saigon.
            "{$quietHours}.time_zone" => ["required_with:{$quietHours}", Rule::in(DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC))],
        ];
    }

    public static function isActive(User $user, ?CarbonInterface $at = null): bool
    {
        $settings = data_get($user->ui_settings, self::UI_SETTINGS_KEY);

        if (! is_array($settings)) {
            return false;
        }

        $at = CarbonImmutable::instance($at ?? now());

        return self::isPaused($settings['paused_until'] ?? null, $at)
            || self::isWithinQuietHours($settings['quiet_hours'] ?? null, $at);
    }

    private static function isPaused(mixed $pausedUntil, CarbonImmutable $at): bool
    {
        return is_string($pausedUntil) && $at->lessThan(CarbonImmutable::parse($pausedUntil));
    }

    // Khung qua nửa đêm (22:00 → 07:00) là hai đoạn: từ giờ bắt đầu tới hết ngày, và từ đầu ngày tới giờ kết thúc.
    private static function isWithinQuietHours(mixed $quietHours, CarbonImmutable $at): bool
    {
        if (! is_array($quietHours) || ($quietHours['enabled'] ?? false) !== true) {
            return false;
        }

        $clock = $at->setTimezone($quietHours['time_zone'])->format('H:i');
        [$start, $end] = [$quietHours['start'], $quietHours['end']];

        return $start < $end
            ? $clock >= $start && $clock < $end
            : $clock >= $start || $clock < $end;
    }
}
