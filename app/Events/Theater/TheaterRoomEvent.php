<?php

namespace App\Events\Theater;

use App\Services\Theater\TheaterRoom;
use Illuminate\Broadcasting\PresenceChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;

// Thay đổi do máy chủ quyết định trong một phòng (ghế, màn chiếu), phát tới mọi người đang ở phòng.
// Chuyển động, cảm xúc, bóng thoại không qua đây: máy khách gửi thẳng cho nhau trên cùng kênh.
final class TheaterRoomEvent implements ShouldBroadcastNow
{
    public const SEAT_CHANGED = 'seat.changed';

    public const SCREEN_CHANGED = 'screen.changed';

    public const EFFECT_TRIGGERED = 'effect.triggered';

    public function __construct(
        public readonly TheaterRoom $room,
        public readonly string $eventName,
        public readonly array $payload,
    ) {}

    public function broadcastOn(): PresenceChannel
    {
        return new PresenceChannel($this->room->channelName());
    }

    public function broadcastAs(): string
    {
        return $this->eventName;
    }

    public function broadcastWith(): array
    {
        return $this->payload;
    }
}
