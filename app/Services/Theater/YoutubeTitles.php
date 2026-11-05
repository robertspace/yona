<?php

namespace App\Services\Theater;

use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Throwable;

// Tên video YouTube để hàng chờ hiện tên thay vì mã. Lấy qua oEmbed (không cần khoá API), nhớ lâu
// vì tên video hiếm khi đổi; lỗi mạng thì để trống, giao diện tự hiện chữ thay thế.
final class YoutubeTitles
{
    private const OEMBED_URL = 'https://www.youtube.com/oembed';

    private const CACHE_SECONDS = 2592000;

    private const TIMEOUT_SECONDS = 3;

    // Mỗi lần thêm chỉ tra tối đa chừng này tên mới; video sau được tra khi tới lượt chiếu.
    private const MAX_LOOKUPS = 40;

    private const MAX_TITLE_LENGTH = 100;

    /**
     * @param  list<string>  $videoIds
     * @return array<string, ?string>
     */
    public function of(array $videoIds): array
    {
        $titles = [];
        $missing = [];
        foreach (array_unique($videoIds) as $videoId) {
            $cached = Cache::get($this->cacheKey($videoId));
            $titles[$videoId] = is_string($cached) ? $cached : null;
            if ($cached === null && count($missing) < self::MAX_LOOKUPS) {
                $missing[] = $videoId;
            }
        }

        foreach ($this->lookup($missing) as $videoId => $title) {
            $titles[$videoId] = $title;
            Cache::put($this->cacheKey($videoId), $title, self::CACHE_SECONDS);
        }

        return $titles;
    }

    /**
     * @param  list<string>  $videoIds
     * @return array<string, string>
     */
    private function lookup(array $videoIds): array
    {
        if ($videoIds === []) {
            return [];
        }

        try {
            $responses = Http::pool(fn (Pool $pool) => array_map(
                fn (string $videoId) => $pool->as($videoId)->timeout(self::TIMEOUT_SECONDS)->get(self::OEMBED_URL, [
                    'url' => "https://www.youtube.com/watch?v={$videoId}",
                    'format' => 'json',
                ]),
                $videoIds,
            ));
        } catch (Throwable) {
            return [];
        }

        $titles = [];
        foreach ($responses as $videoId => $response) {
            $title = $response instanceof Response && $response->successful() ? $response->json('title') : null;
            if (is_string($title) && $title !== '') {
                $titles[(string) $videoId] = mb_substr($title, 0, self::MAX_TITLE_LENGTH);
            }
        }

        return $titles;
    }

    private function cacheKey(string $videoId): string
    {
        return "theater:youtube-title:{$videoId}";
    }
}
