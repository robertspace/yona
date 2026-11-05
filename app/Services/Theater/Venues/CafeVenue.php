<?php

namespace App\Services\Theater\Venues;

// Quán cà phê: mỗi bàn hai ghế (mô hình bàn có sẵn ghế), góc sân khấu nhỏ có màn chiếu nhạc chung.
final class CafeVenue extends Venue
{
    public const KEY = 'cafe';

    private const TABLES = [[-3.2, -0.6], [0.0, -0.6], [3.2, -0.6], [-3.2, 2.8], [0.0, 2.8], [3.2, 2.8]];

    private const TABLE_SCALE = 1.25;

    // Hai ghế có sẵn trong mô hình bàn, đo từ tâm bàn ở tỉ lệ TABLE_SCALE; người ngồi quay mặt vào bàn.
    private const CHAIR_OFFSETS = ['A' => [-0.41, -0.08], 'B' => [0.46, -0.08]];

    private const SEAT_HEIGHT = 0.27;

    // Sân khấu trong góc: ai đứng lên thì cả quán nghe (open mic).
    private const STAGE = ['x' => 0.0, 'z' => -4.2, 'width' => 4.2, 'depth' => 1.8, 'height' => 0.3];

    // Người đứng (chưa ngồi bàn nào) nghe nhau trong bán kính này.
    private const STANDING_FALLOFF_RADIUS = 3.0;

    public function key(): string
    {
        return self::KEY;
    }

    protected function ambience(): string
    {
        return 'cafe';
    }

    protected function dimensions(): array
    {
        return ['width' => 11.0, 'depth' => 10.5, 'wallHeight' => 3.6];
    }

    protected function seats(): array
    {
        $seats = [];
        foreach (self::TABLES as $index => [$x, $z]) {
            foreach (self::CHAIR_OFFSETS as $side => [$offsetX, $offsetZ]) {
                $seats[] = $this->seat(
                    id: 'T'.($index + 1).$side,
                    x: round($x + $offsetX, 3),
                    z: round($z + $offsetZ, 3),
                    facing: round(atan2(-$offsetX, -$offsetZ), 3),
                    height: self::SEAT_HEIGHT,
                    zone: 'T'.($index + 1),
                );
            }
        }

        return $seats;
    }

    protected function props(): array
    {
        return array_map(fn (array $table) => $this->prop('cafe-table', $table[0], $table[1], 0.0, self::TABLE_SCALE), self::TABLES);
    }

    protected function screens(): array
    {
        return [$this->screenAt('stage-screen', self::SCREEN_SHARED, [0.0, 2.2, -5.18], 0.0, 2.8, 1.575)];
    }

    protected function audio(): array
    {
        return ['falloffRadius' => self::STANDING_FALLOFF_RADIUS, 'stage' => self::STAGE];
    }

    protected function spawnPoint(): array
    {
        return ['x' => 1.6, 'z' => 4.3];
    }
}
