<?php

namespace App\Services\Theater;

// Trạng thái một màn chiếu. Hai nguồn: video YouTube (máy chủ giữ mốc chuẩn: bắt đầu lúc nào,
// dừng ở giây thứ mấy; mỗi máy khách tự tính vị trí nên cả phòng xem khớp nhau) hoặc màn hình
// một người đang chia sẻ qua thoại của phòng (máy khách gắn luồng hình của người đó lên màn).
// Màn có hàng chờ video: hết video thì chiếu video kế tiếp, ai trong phòng cũng thêm, bỏ, chuyển được.
final readonly class ScreenPlayback
{
    public const SOURCE_YOUTUBE = 'youtube';

    public const SOURCE_SHARE = 'share';

    public const MAX_QUEUE = 200;

    /** @param list<array{videoId: string, title: ?string}> $queue */
    private function __construct(
        public string $source,
        public ?string $videoId,
        public ?string $title,
        public int $startedAtMs,
        public ?float $pausedAtSeconds,
        public int $setByUserId,
        public array $queue,
    ) {}

    /**
     * @param  array{videoId: string, title: ?string}  $video
     * @param  list<array{videoId: string, title: ?string}>  $queue
     */
    public static function start(array $video, int $userId, array $queue = []): self
    {
        return new self(self::SOURCE_YOUTUBE, $video['videoId'], $video['title'], self::nowMs(), null, $userId, self::capped($queue));
    }

    /** @param list<array{videoId: string, title: ?string}> $queue */
    public static function share(int $userId, array $queue = []): self
    {
        return new self(self::SOURCE_SHARE, null, null, self::nowMs(), null, $userId, $queue);
    }

    public static function fromArray(array $state): self
    {
        return new self(
            $state['source'] ?? self::SOURCE_YOUTUBE,
            $state['videoId'] ?? null,
            $state['title'] ?? null,
            (int) $state['startedAt'],
            isset($state['pausedAt']) ? (float) $state['pausedAt'] : null,
            (int) $state['setBy'],
            array_values(array_filter($state['queue'] ?? [], fn ($item) => is_array($item) && isset($item['videoId']))),
        );
    }

    public function isShare(): bool
    {
        return $this->source === self::SOURCE_SHARE;
    }

    // Tạm dừng/tiếp tục chỉ có nghĩa với video; màn hình chia sẻ thì người chia sẻ tự điều khiển.
    public function pause(int $userId): self
    {
        if ($this->isShare() || $this->pausedAtSeconds !== null) {
            return $this;
        }

        return $this->with(pausedAt: (self::nowMs() - $this->startedAtMs) / 1000, userId: $userId);
    }

    public function resume(int $userId): self
    {
        if ($this->isShare() || $this->pausedAtSeconds === null) {
            return $this;
        }

        return $this->with(startedAt: self::nowMs() - (int) round($this->pausedAtSeconds * 1000), pausedAt: null, userId: $userId);
    }

    // Tua tới giây bất kỳ: đang dừng thì giữ dừng ở mốc mới, đang chạy thì cả phòng chạy tiếp từ mốc mới.
    public function seekTo(float $seconds, int $userId): self
    {
        if ($this->isShare()) {
            return $this;
        }
        if ($this->pausedAtSeconds !== null) {
            return $this->with(pausedAt: $seconds, userId: $userId);
        }

        return $this->with(startedAt: self::nowMs() - (int) round($seconds * 1000), userId: $userId);
    }

    /** @param list<array{videoId: string, title: ?string}> $videos */
    public function enqueue(array $videos): self
    {
        return $this->with(queue: self::capped([...$this->queue, ...$videos]));
    }

    // Chiếu video đầu hàng chờ. Hàng chờ trống thì giữ nguyên (màn hiện "đã chiếu xong").
    public function advance(int $userId): self
    {
        return $this->playFromQueue(0, $userId);
    }

    // Chiếu ngay một video trong hàng chờ; các video đứng trước nó vẫn giữ chỗ.
    public function playFromQueue(int $index, int $userId): self
    {
        $video = $this->queue[$index] ?? null;
        if ($video === null) {
            return $this;
        }
        $rest = $this->queue;
        array_splice($rest, $index, 1);

        return self::start($video, $userId, $rest);
    }

    /** @param  list<int>  $indexes */
    public function removeFromQueue(array $indexes): self
    {
        [, $rest] = $this->partitionQueue($indexes);

        return $this->with(queue: $rest);
    }

    // Đưa các video đã chọn lên đầu hàng chờ, giữ thứ tự giữa chúng: chiếu ngay sau video hiện tại.
    /** @param  list<int>  $indexes */
    public function prioritize(array $indexes): self
    {
        [$picked, $rest] = $this->partitionQueue($indexes);

        return $this->with(queue: [...$picked, ...$rest]);
    }

    public function clearQueue(): self
    {
        return $this->with(queue: []);
    }

    /** @return list<string> mã các video (đang chiếu và trong hàng chờ) chưa có tên */
    public function untitledVideoIds(): array
    {
        $ids = array_map(fn (array $video) => $video['videoId'], array_filter($this->queue, fn (array $video) => $video['title'] === null));
        if ($this->videoId !== null && $this->title === null) {
            array_unshift($ids, $this->videoId);
        }

        return array_values(array_unique($ids));
    }

    /** @param  array<string, ?string>  $titles  tên theo mã video; chỉ điền chỗ còn trống */
    public function withTitles(array $titles): self
    {
        $queue = array_map(fn (array $video) => $video['title'] === null ? ['videoId' => $video['videoId'], 'title' => $titles[$video['videoId']] ?? null] : $video, $this->queue);
        $title = $this->title ?? ($this->videoId !== null ? $titles[$this->videoId] ?? null : null);

        return new self($this->source, $this->videoId, $title, $this->startedAtMs, $this->pausedAtSeconds, $this->setByUserId, $queue);
    }

    public function toArray(): array
    {
        return [
            'source' => $this->source,
            'videoId' => $this->videoId,
            'title' => $this->title,
            'startedAt' => $this->startedAtMs,
            'pausedAt' => $this->pausedAtSeconds,
            'setBy' => $this->setByUserId,
            'queue' => $this->queue,
        ];
    }

    public static function nowMs(): int
    {
        return (int) floor(microtime(true) * 1000);
    }

    /**
     * @param  list<array{videoId: string, title: ?string}>  $queue
     * @return list<array{videoId: string, title: ?string}>
     */
    private static function capped(array $queue): array
    {
        return array_slice(array_values($queue), 0, self::MAX_QUEUE);
    }

    /**
     * @param  list<int>  $indexes
     * @return array{0: list<array{videoId: string, title: ?string}>, 1: list<array{videoId: string, title: ?string}>}
     */
    private function partitionQueue(array $indexes): array
    {
        $chosen = array_flip($indexes);
        $picked = [];
        $rest = [];
        foreach ($this->queue as $index => $video) {
            if (isset($chosen[$index])) {
                $picked[] = $video;
            } else {
                $rest[] = $video;
            }
        }

        return [$picked, $rest];
    }

    private function with(?int $startedAt = null, float|false|null $pausedAt = false, ?int $userId = null, ?array $queue = null): self
    {
        return new self(
            $this->source,
            $this->videoId,
            $this->title,
            $startedAt ?? $this->startedAtMs,
            $pausedAt === false ? $this->pausedAtSeconds : $pausedAt,
            $userId ?? $this->setByUserId,
            $queue ?? $this->queue,
        );
    }
}
