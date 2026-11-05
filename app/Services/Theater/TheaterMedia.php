<?php

namespace App\Services\Theater;

use App\Models\User;
use App\Services\Calls\Media\JoinTicket;
use App\Services\Calls\Media\MediaDrivers;
use App\Services\Calls\Media\MediaSource;
use App\Services\Calls\Media\ParticipantPermissions;
use App\Services\Calls\Media\RoomSpec;
use App\Services\Calls\Media\TicketRequest;
use App\Services\Calls\ParticipantIdentity;
use App\Services\Theater\Venues\Venue;

// Thoại và chia sẻ màn hình của một phòng Theater, qua nhà cung cấp media chung của Yona
// (không dựng lõi gọi thứ hai). Tên phòng media không phải UUID nên bộ ghi cuộc gọi bỏ qua.
// Nhà cung cấp chưa cấu hình thì phòng vẫn chạy, chỉ không có thoại và chia sẻ màn hình.
final class TheaterMedia
{
    private const ROOM_PREFIX = 'theater-';

    private const EMPTY_TIMEOUT_SECONDS = 300;

    private const DEPARTURE_TIMEOUT_SECONDS = 20;

    private const TICKET_TTL_SECONDS = 6 * 3600;

    // Không có camera: nhân vật 3D thay mặt người dùng.
    private const PUBLISHABLE_SOURCES = [MediaSource::Microphone, MediaSource::Screen, MediaSource::ScreenAudio];

    public function __construct(private readonly MediaDrivers $drivers) {}

    public function isAvailable(): bool
    {
        return $this->drivers->defaultIsConfigured();
    }

    public function ticket(TheaterRoom $room, Venue $venue, User $user): ?JoinTicket
    {
        if (! $this->isAvailable()) {
            return null;
        }

        $driver = $this->drivers->default();
        $mediaRoom = self::ROOM_PREFIX.$room->id();
        $driver->rooms()->open(new RoomSpec($mediaRoom, $venue->capacity(), self::EMPTY_TIMEOUT_SECONDS, self::DEPARTURE_TIMEOUT_SECONDS));

        return $driver->tickets()->issue(new TicketRequest(
            room: $mediaRoom,
            identity: ParticipantIdentity::forUser($user->id)->toString(),
            displayName: $user->availableName(),
            permissions: new ParticipantPermissions(self::PUBLISHABLE_SOURCES),
            ttlSeconds: self::TICKET_TTL_SECONDS,
        ));
    }
}
