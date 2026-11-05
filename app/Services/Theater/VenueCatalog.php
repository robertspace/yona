<?php

namespace App\Services\Theater;

use App\Services\Theater\Venues\CafeVenue;
use App\Services\Theater\Venues\CinemaVenue;
use App\Services\Theater\Venues\NetCafeVenue;
use App\Services\Theater\Venues\Venue;

// Sổ các kiểu không gian đang mở. Thêm kiểu mới = thêm một lớp Venue và một dòng ở đây.
final class VenueCatalog
{
    private const VENUES = [CinemaVenue::class, NetCafeVenue::class, CafeVenue::class];

    /** @return list<Venue> */
    public function all(): array
    {
        return array_map(fn (string $venueClass) => app($venueClass), self::VENUES);
    }

    public function find(string $key): ?Venue
    {
        foreach ($this->all() as $venue) {
            if ($venue->key() === $key) {
                return $venue;
            }
        }

        return null;
    }
}
