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

    // Video không tra được tên (riêng tư, đã xoá, lỗi mạng) nhớ là "không có" một lúc, để mỗi lần
    // tua/tạm dừng không tra lại cả loạt.
    private const MISSING_CACHE_SECONDS = 3600;

    private const TIMEOUT_SECONDS = 3;

    // Tra đủ tên cho cả một playlist dài (bằng sức chứa hàng chờ), mỗi đợt chừng này yêu cầu song song.
    private const MAX_LOOKUPS = ScreenPlayback::MAX_QUEUE + 1;

    private const CONCURRENT_LOOKUPS = 25;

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
            $titles[$videoId] = is_string($cached) && $cached !== '' ? $cached : null;
            if ($cached === null && count($missing) < self::MAX_LOOKUPS) {
                $missing[] = $videoId;
            }
        }

        $found = $this->lookup($missing);
        foreach ($missing as $videoId) {
            $title = $found[$videoId] ?? null;
            $titles[$videoId] = $title;
            Cache::put($this->cacheKey($videoId), $title ?? '', $title === null ? self::MISSING_CACHE_SECONDS : self::CACHE_SECONDS);
        }

        return $titles;
    }

    /**
     * @param  list<string>  $videoIds
     * @return array<string, string>
     */
    private function lookup(array $videoIds): array
    {
        $titles = [];
        foreach (array_chunk($videoIds, self::CONCURRENT_LOOKUPS) as $batch) {
            try {
                $responses = Http::pool(fn (Pool $pool) => array_map(
                    fn (string $videoId) => $pool->as($videoId)->timeout(self::TIMEOUT_SECONDS)->get(self::OEMBED_URL, [
                        'url' => "https://www.youtube.com/watch?v={$videoId}",
                        'format' => 'json',
                    ]),
                    $batch,
                ));
            } catch (Throwable) {
                continue;
            }
            foreach ($responses as $videoId => $response) {
                $title = $response instanceof Response && $response->successful() ? $response->json('title') : null;
                if (is_string($title) && $title !== '') {
                    $titles[(string) $videoId] = mb_substr($title, 0, self::MAX_TITLE_LENGTH);
                }
            }
        }

        return $titles;
    }

    private function cacheKey(string $videoId): string
    {
        return "theater:youtube-title:{$videoId}";
    }
}
