<?php

namespace App\Services\Theater;

use App\Models\User;

// Thông tin một người hiện trên nhân vật của họ; trang phòng và kênh presence dùng chung một dạng.
final class TheaterPerson
{
    // Màu áo nhân vật người dùng chọn ở sảnh, lưu trong ui_settings (danh sách màu nằm ở phía cảnh 3D).
    public const OUTFIT_SETTING = 'theater_outfit';

    private const OUTFIT_PATTERN = '/^[a-z]{1,20}$/';

    /** @return array{id: int, name: string, username: ?string, avatarUrl: ?string, outfit: ?string} */
    public static function of(User $user): array
    {
        $outfit = data_get($user->ui_settings, self::OUTFIT_SETTING);

        return [
            'id' => $user->id,
            'name' => $user->availableName(),
            'username' => $user->username,
            'avatarUrl' => $user->avatarUrl() ?: null,
            'outfit' => is_string($outfit) && preg_match(self::OUTFIT_PATTERN, $outfit) === 1 ? $outfit : null,
        ];
    }
}
