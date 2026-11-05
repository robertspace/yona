<?php

namespace App\Services\Theater\Venues;

// Quán net: mỗi bàn một máy có màn riêng do người ngồi điều khiển, TV treo tường chiếu chung.
final class NetCafeVenue extends Venue
{
    public const KEY = 'net-cafe';

    private const DESK_COLUMNS = [-3.3, -1.1, 1.1, 3.3];

    private const DESK_ROWS = [-2.4, 0.4, 3.2];

    private const DESK_SCALE = 1.25;

    // Người ngồi trước bàn, cách tâm bàn về phía cửa.
    private const SEAT_OFFSET_Z = 0.78;

    private const SEAT_HEIGHT = 0.5;

    // Màn riêng phủ đúng mặt kính màn hình của mô hình bàn máy (đo ở tỉ lệ DESK_SCALE), nhô ra trước kính một chút.
    private const MONITOR_OFFSET = [-0.104, 0.76, -0.1];

    private const MONITOR_SIZE = [0.5, 0.33];

    public function key(): string
    {
        return self::KEY;
    }

    protected function ambience(): string
    {
        return 'net-cafe';
    }

    protected function dimensions(): array
    {
        return ['width' => 10.5, 'depth' => 11.0, 'wallHeight' => 3.4];
    }

    protected function seats(): array
    {
        return array_map(fn (array $desk) => $this->seat(
            id: $desk['seatId'],
            x: $desk['x'],
            z: round($desk['z'] + self::SEAT_OFFSET_Z, 3),
            facing: M_PI,
            height: self::SEAT_HEIGHT,
            pose: self::POSE_GAME,
            model: 'stool',
        ), $this->desks());
    }

    protected function props(): array
    {
        return array_map(fn (array $desk) => $this->prop('net-desk', $desk['x'], $desk['z'], 0.0, self::DESK_SCALE), $this->desks());
    }

    protected function screens(): array
    {
        [$offsetX, $offsetY, $offsetZ] = self::MONITOR_OFFSET;
        [$monitorWidth, $monitorHeight] = self::MONITOR_SIZE;

        $monitors = array_map(fn (array $desk) => $this->screenAt(
            'pc-'.$desk['seatId'],
            self::SCREEN_PERSONAL,
            [round($desk['x'] + $offsetX, 3), $offsetY, round($desk['z'] + $offsetZ, 3)],
            0.0,
            $monitorWidth,
            $monitorHeight,
            $desk['seatId'],
        ), $this->desks());

        return [$this->screenAt('wall-tv', self::SCREEN_SHARED, [0.0, 2.05, -5.38], 0.0, 3.6, 2.02), ...$monitors];
    }

    // Nghe người ngồi quanh mình, xa thì nhỏ dần như trong quán thật.
    protected function audio(): array
    {
        return ['falloffRadius' => 4.5, 'stage' => null];
    }

    protected function spawnPoint(): array
    {
        return ['x' => 0.0, 'z' => 4.8];
    }

    /** @return list<array{seatId: string, x: float, z: float}> */
    private function desks(): array
    {
        $desks = [];
        foreach (self::DESK_ROWS as $rowIndex => $z) {
            foreach (self::DESK_COLUMNS as $columnIndex => $x) {
                $desks[] = ['seatId' => 'M'.($rowIndex * count(self::DESK_COLUMNS) + $columnIndex + 1), 'x' => $x, 'z' => $z];
            }
        }

        return $desks;
    }
}
