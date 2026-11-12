<?php

namespace App\Services\Theater;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Throwable;

// Tìm video YouTube theo tên (ví dụ tên bài hát) để thêm vào màn chiếu mà không cần dán link.
// Đọc trang kết quả tìm kiếm công khai (không cần khoá API), lấy video đầu tiên; lỗi mạng thì coi như không thấy.
final class YoutubeSearch
{
    private const RESULTS_URL = 'https://www.youtube.com/results';

    // Bộ lọc "chỉ video" của YouTube, để không ra kênh hay playlist.
    private const ONLY_VIDEOS_FILTER = 'EgIQAQ==';

    private const INITIAL_DATA_PATTERN = '~var ytInitialData = (\{.*?\});</script>~s';

    private const CACHE_SECONDS = 86400;

    private const TIMEOUT_SECONDS = 5;

    private const MAX_TITLE_LENGTH = 100;

    private const BROWSER_USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

    /** @return array{videoId: string, title: ?string}|null */
    public function firstVideo(string $query): ?array
    {
        $query = trim(preg_replace('~\s+~u', ' ', $query) ?? '');
        if ($query === '') {
            return null;
        }

        $cacheKey = 'theater:youtube-search:'.sha1(mb_strtolower($query));
        $cached = Cache::get($cacheKey);
        if (is_array($cached)) {
            return $cached;
        }

        $found = $this->lookup($query);
        if ($found !== null) {
            Cache::put($cacheKey, $found, self::CACHE_SECONDS);
        }

        return $found;
    }

    /** @return array{videoId: string, title: ?string}|null */
    private function lookup(string $query): ?array
    {
        try {
            $response = Http::timeout(self::TIMEOUT_SECONDS)
                ->withHeaders(['User-Agent' => self::BROWSER_USER_AGENT, 'Accept-Language' => 'vi,en;q=0.8'])
                // Bỏ qua trang hỏi đồng ý cookie mà YouTube hiện cho máy chủ ở một số vùng.
                ->withCookies(['SOCS' => 'CAI'], 'youtube.com')
                ->get(self::RESULTS_URL, ['search_query' => $query, 'sp' => self::ONLY_VIDEOS_FILTER, 'hl' => 'vi', 'gl' => 'VN']);
        } catch (Throwable) {
            return null;
        }

        if (! $response->successful() || preg_match(self::INITIAL_DATA_PATTERN, $response->body(), $matches) !== 1) {
            return null;
        }

        $renderer = $this->firstVideoRenderer(json_decode($matches[1], true));
        $videoId = $renderer['videoId'] ?? null;
        if (! is_string($videoId) || YoutubeVideoId::from($videoId) === null) {
            return null;
        }

        $title = $renderer['title']['runs'][0]['text'] ?? null;

        return ['videoId' => $videoId, 'title' => is_string($title) && $title !== '' ? mb_substr($title, 0, self::MAX_TITLE_LENGTH) : null];
    }

    // Kết quả nằm sâu trong cây dữ liệu của trang và cấu trúc bọc ngoài hay đổi; chỉ dựa vào khối videoRenderer.
    private function firstVideoRenderer(mixed $node): ?array
    {
        if (! is_array($node)) {
            return null;
        }
        if (isset($node['videoRenderer']['videoId'])) {
            return $node['videoRenderer'];
        }
        foreach ($node as $child) {
            $found = $this->firstVideoRenderer($child);
            if ($found !== null) {
                return $found;
            }
        }

        return null;
    }
}
