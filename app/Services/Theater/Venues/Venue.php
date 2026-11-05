<?php

namespace App\Services\Theater\Venues;

// Một kiểu không gian (rạp, quán net, quán cà phê…) khai báo mặt bằng của mình: kích thước,
// đồ vật, chỗ ngồi, màn chiếu. Lõi phòng và cảnh 3D chỉ đọc khai báo này, nên thêm kiểu mới
// là thêm một lớp con, không sửa lõi.
abstract class Venue
{
    public const SCREEN_SHARED = 'shared';

    public const SCREEN_PERSONAL = 'personal';

    public const POSE_SIT = 'sit';

    public const POSE_GAME = 'game';

    // Số người đứng thêm ngoài số ghế trước khi phòng công khai mở phòng mới.
    private const STANDING_ROOM = 8;

    abstract public function key(): string;

    // Khoá giao diện (đèn, tường, đồ trang trí) mà cảnh 3D dùng để dựng phần không mang nghiệp vụ.
    abstract protected function ambience(): string;

    /** @return array{width: float, depth: float, wallHeight: float} */
    abstract protected function dimensions(): array;

    /** @return list<array<string, mixed>> */
    abstract protected function seats(): array;

    /** @return list<array<string, mixed>> */
    abstract protected function props(): array;

    /** @return list<array<string, mixed>> */
    abstract protected function screens(): array;

    /** @return array{x: float, z: float} */
    abstract protected function spawnPoint(): array;

    // Cách người trong phòng nghe nhau: null = cả phòng nghe như nhau; số = nghe rõ trong bán kính
    // đó (mét) rồi nhỏ dần; ghế cùng vùng (cùng bàn) thì nghe trọn, khác vùng chỉ nghe rì rầm;
    // đứng trên sân khấu thì cả phòng nghe.
    /** @return array{falloffRadius: ?float, stage: ?array{x: float, z: float, width: float, depth: float, height: float}} */
    protected function audio(): array
    {
        return ['falloffRadius' => null, 'stage' => null];
    }

    public function capacity(): int
    {
        return count($this->seats()) + self::STANDING_ROOM;
    }

    public function hasSeat(string $seatId): bool
    {
        return in_array($seatId, array_column($this->seats(), 'id'), true);
    }

    public function findScreen(string $screenId): ?array
    {
        foreach ($this->screens() as $screen) {
            if ($screen['id'] === $screenId) {
                return $screen;
            }
        }

        return null;
    }

    public function screenOfSeat(string $seatId): ?array
    {
        foreach ($this->screens() as $screen) {
            if ($screen['seatId'] === $seatId) {
                return $screen;
            }
        }

        return null;
    }

    /** @return array<string, mixed> */
    public function layout(): array
    {
        return [
            'key' => $this->key(),
            'ambience' => $this->ambience(),
            'capacity' => $this->capacity(),
            ...$this->dimensions(),
            'spawn' => $this->spawnPoint(),
            'seats' => $this->seats(),
            'props' => $this->props(),
            'screens' => $this->screens(),
            'audio' => $this->audio(),
        ];
    }

    /** @return array<string, mixed> */
    protected function seat(string $id, float $x, float $z, float $facing, float $height, string $pose = self::POSE_SIT, ?string $model = null, ?string $zone = null): array
    {
        return ['id' => $id, 'x' => $x, 'z' => $z, 'facing' => $facing, 'height' => $height, 'pose' => $pose, 'model' => $model, 'zone' => $zone];
    }

    /** @return array<string, mixed> */
    protected function prop(string $model, float $x, float $z, float $rotation = 0.0, float $scale = 1.0): array
    {
        return ['model' => $model, 'x' => $x, 'z' => $z, 'rotation' => $rotation, 'scale' => $scale];
    }

    /** @return array<string, mixed> */
    protected function screenAt(string $id, string $kind, array $center, float $rotation, float $width, float $height, ?string $seatId = null): array
    {
        [$x, $y, $z] = $center;

        return ['id' => $id, 'kind' => $kind, 'x' => $x, 'y' => $y, 'z' => $z, 'rotation' => $rotation, 'width' => $width, 'height' => $height, 'seatId' => $seatId];
    }
}
