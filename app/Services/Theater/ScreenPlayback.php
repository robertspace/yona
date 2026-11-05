<?php

namespace App\Services\Theater;

// Trạng thái một màn chiếu. Hai nguồn: video YouTube (máy chủ giữ mốc chuẩn: bắt đầu lúc nào,
// dừng ở giây thứ mấy; mỗi máy khách tự tính vị trí nên cả phòng xem khớp nhau) hoặc màn hình
// một người đang chia sẻ qua thoại của phòng (máy khách gắn luồng hình của người đó lên màn).
final readonly class ScreenPlayback
{
    public const SOURCE_YOUTUBE = 'youtube';

    public const SOURCE_SHARE = 'share';

    private function __construct(
        public string $source,
        public ?string $videoId,
        public int $startedAtMs,
        public ?float $pausedAtSeconds,
        public int $setByUserId,
    ) {}

    public static function start(string $videoId, int $userId): self
    {
        return new self(self::SOURCE_YOUTUBE, $videoId, self::nowMs(), null, $userId);
    }

    public static function share(int $userId): self
    {
        return new self(self::SOURCE_SHARE, null, self::nowMs(), null, $userId);
    }

    public static function fromArray(array $state): self
    {
        return new self(
            $state['source'] ?? self::SOURCE_YOUTUBE,
            $state['videoId'] ?? null,
            (int) $state['startedAt'],
            isset($state['pausedAt']) ? (float) $state['pausedAt'] : null,
            (int) $state['setBy'],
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

        return new self($this->source, $this->videoId, $this->startedAtMs, (self::nowMs() - $this->startedAtMs) / 1000, $userId);
    }

    public function resume(int $userId): self
    {
        if ($this->isShare() || $this->pausedAtSeconds === null) {
            return $this;
        }

        return new self($this->source, $this->videoId, self::nowMs() - (int) round($this->pausedAtSeconds * 1000), null, $userId);
    }

    public function toArray(): array
    {
        return [
            'source' => $this->source,
            'videoId' => $this->videoId,
            'startedAt' => $this->startedAtMs,
            'pausedAt' => $this->pausedAtSeconds,
            'setBy' => $this->setByUserId,
        ];
    }

    public static function nowMs(): int
    {
        return (int) floor(microtime(true) * 1000);
    }
}
