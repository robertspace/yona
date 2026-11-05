<?php

namespace App\Services\Theater\Venues;

// Rạp phim: một màn lớn chung, các hàng ghế quay về màn.
final class CinemaVenue extends Venue
{
    public const KEY = 'cinema';

    private const ROWS = 5;

    private const SEATS_PER_ROW = 8;

    private const SEAT_SPACING = 1.05;

    private const ROW_SPACING = 1.45;

    private const FIRST_ROW_Z = -1.2;

    private const SEAT_HEIGHT = 0.42;

    public function key(): string
    {
        return self::KEY;
    }

    protected function ambience(): string
    {
        return 'cinema';
    }

    protected function dimensions(): array
    {
        return ['width' => 12.0, 'depth' => 15.0, 'wallHeight' => 5.0];
    }

    protected function seats(): array
    {
        $seats = [];
        $rowStartX = -(self::SEATS_PER_ROW - 1) * self::SEAT_SPACING / 2;

        for ($row = 0; $row < self::ROWS; $row++) {
            for ($column = 0; $column < self::SEATS_PER_ROW; $column++) {
                $seats[] = $this->seat(
                    id: chr(ord('A') + $row).($column + 1),
                    x: round($rowStartX + $column * self::SEAT_SPACING, 3),
                    z: round(self::FIRST_ROW_Z + $row * self::ROW_SPACING, 3),
                    facing: M_PI,
                    height: self::SEAT_HEIGHT,
                    model: 'cinema-seat',
                );
            }
        }

        return $seats;
    }

    protected function props(): array
    {
        return [];
    }

    protected function screens(): array
    {
        return [$this->screenAt('main', self::SCREEN_SHARED, [0.0, 2.7, -7.3], 0.0, 8.8, 4.95)];
    }

    protected function spawnPoint(): array
    {
        return ['x' => 0.0, 'z' => 6.3];
    }
}
