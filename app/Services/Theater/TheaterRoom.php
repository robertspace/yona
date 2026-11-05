<?php

namespace App\Services\Theater;

use App\Services\Theater\Venues\Venue;

// Định danh một phòng: kiểu không gian + phiên bản. Phòng công khai đánh số (cinema.1, cinema.2…),
// phòng riêng mang mã mời (cinema.p-k3x9q2ab). Tên kênh realtime và khoá Redis đều suy ra từ đây.
final readonly class TheaterRoom
{
    private const PRIVATE_PREFIX = 'p-';

    private const ID_PATTERN = '/^([a-z-]+)\.((?:p-[a-z0-9]{8})|[1-9][0-9]{0,2})$/';

    private function __construct(public string $venueKey, public string $instance) {}

    public static function publicInstance(Venue $venue, int $number): self
    {
        return new self($venue->key(), (string) $number);
    }

    public static function privateRoom(Venue $venue, string $code): self
    {
        return new self($venue->key(), self::PRIVATE_PREFIX.$code);
    }

    public static function parse(string $roomId): ?self
    {
        return preg_match(self::ID_PATTERN, $roomId, $matches) === 1 ? new self($matches[1], $matches[2]) : null;
    }

    public function id(): string
    {
        return "{$this->venueKey}.{$this->instance}";
    }

    public function channelName(): string
    {
        return "theater.{$this->id()}";
    }

    public function isPrivate(): bool
    {
        return str_starts_with($this->instance, self::PRIVATE_PREFIX);
    }

    public function privateCode(): ?string
    {
        return $this->isPrivate() ? substr($this->instance, strlen(self::PRIVATE_PREFIX)) : null;
    }
}
