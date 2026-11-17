<?php

namespace App\Services\Channels;

use Closure;
use Illuminate\Support\Facades\Cache;

use function Illuminate\Support\defer;

/**
 * Cache danh bạ nhóm của một kênh để mở hội thoại nhóm không chờ nhà cung cấp:
 * còn mới thì dùng ngay; hết hạn mà còn bản cũ thì trả bản cũ và làm mới sau khi
 * phản hồi đã gửi; chưa có gì thì mới hỏi thẳng, và hỏi lỗi thì nghỉ một lúc
 * thay vì để mỗi lần mở lại chờ hết thời gian chờ.
 */
final class GroupDirectoryCache
{
    private const FRESH_SECONDS = 600;

    private const STALE_SECONDS = 86400;

    private const REFRESH_LOCK_SECONDS = 60;

    private const FAILURE_BACKOFF_SECONDS = 60;

    /**
     * @param  Closure(): (list<array{external_id: string, name: string, avatar: string|null}>|null)  $fetch  null khi kênh không trả được danh bạ
     * @return list<array{external_id: string, name: string, avatar: string|null}>
     */
    public static function remember(string $key, Closure $fetch): array
    {
        $fresh = Cache::get($key);

        if (is_array($fresh)) {
            return $fresh;
        }

        $stale = Cache::get($key.':stale');

        if (is_array($stale)) {
            if (Cache::add($key.':refreshing', true, self::REFRESH_LOCK_SECONDS)) {
                defer(fn () => self::refresh($key, $fetch));
            }

            return $stale;
        }

        if (Cache::has($key.':failed')) {
            return [];
        }

        return self::refresh($key, $fetch) ?? [];
    }

    /** @param Closure(): (list<array{external_id: string, name: string, avatar: string|null}>|null) $fetch */
    private static function refresh(string $key, Closure $fetch): ?array
    {
        $members = $fetch();

        if ($members === null) {
            Cache::put($key.':failed', true, self::FAILURE_BACKOFF_SECONDS);

            return null;
        }

        Cache::put($key, $members, self::FRESH_SECONDS);
        Cache::put($key.':stale', $members, self::STALE_SECONDS);

        return $members;
    }
}
