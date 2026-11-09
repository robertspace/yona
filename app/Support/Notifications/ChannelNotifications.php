<?php

namespace App\Support\Notifications;

use App\Models\Message;
use App\Models\Notification;
use App\Models\User;
use App\Services\Messages\OutboundMentionsBuilder;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Validation\Rule;

/**
 * Mỗi người tự chọn mức thông báo cho từng kênh của mình: tắt tiếng một lúc hoặc cho tới khi bật lại, và báo
 * mọi tin, chỉ khi được nhắc tên, hay không báo. Lưu ở `users.ui_settings.channel_notifications`, khoá là id kênh.
 * Kênh không cho báo thì không tạo thông báo (nên không đẩy, không email); tin vẫn vào hộp thư và vẫn đếm chưa đọc.
 * Giao diện đọc cùng dữ liệu ở resources/js/dashboard/notifications/channelNotifications.ts để tắt âm báo trong trang.
 */
final class ChannelNotifications
{
    public const UI_SETTINGS_KEY = 'channel_notifications';

    public const LEVEL_ALL = 'all';

    public const LEVEL_MENTIONS = 'mentions';

    public const LEVEL_NONE = 'none';

    /** Luật kiểm cho `ui_settings.channel_notifications` trong request cập nhật hồ sơ. */
    public static function rules(): array
    {
        $field = 'ui_settings.'.self::UI_SETTINGS_KEY;

        return [
            $field => ['sometimes', 'array'],
            "{$field}.*" => ['array:level,muted,muted_until'],
            "{$field}.*.level" => ['sometimes', Rule::in([self::LEVEL_ALL, self::LEVEL_MENTIONS, self::LEVEL_NONE])],
            "{$field}.*.muted" => ['sometimes', 'boolean'],
            "{$field}.*.muted_until" => ['nullable', 'date'],
        ];
    }

    public static function allows(User $user, int $inboxId, string $notificationType, ?Message $message = null, ?CarbonInterface $at = null): bool
    {
        if (in_array($notificationType, Notification::SELF_REQUESTED_PUSH_TYPES, true)) {
            return true;
        }

        $setting = data_get($user->ui_settings, self::UI_SETTINGS_KEY.'.'.$inboxId);

        if (! is_array($setting)) {
            return true;
        }

        if (self::isMuted($setting, CarbonImmutable::instance($at ?? now()))) {
            return false;
        }

        return match ($setting['level'] ?? self::LEVEL_ALL) {
            self::LEVEL_NONE => false,
            self::LEVEL_MENTIONS => $notificationType === 'conversation_mention' || self::mentionsEveryone($message),
            default => true,
        };
    }

    // Tắt tiếng không kèm giờ là cho tới khi bật lại; có giờ thì qua giờ đó tự hết.
    private static function isMuted(array $setting, CarbonImmutable $at): bool
    {
        if (($setting['muted'] ?? false) !== true) {
            return false;
        }

        $until = $setting['muted_until'] ?? null;

        return ! is_string($until) || $at->lessThan(CarbonImmutable::parse($until));
    }

    private static function mentionsEveryone(?Message $message): bool
    {
        $mentionedIds = array_column(array_filter((array) ($message?->content_attributes['mentions'] ?? []), 'is_array'), 'external_id');

        return in_array(OutboundMentionsBuilder::EVERYONE, $mentionedIds, true);
    }
}
