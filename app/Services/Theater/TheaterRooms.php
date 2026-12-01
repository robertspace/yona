<?php

namespace App\Services\Theater;

use App\Events\Theater\TheaterRoomEvent;
use App\Services\Theater\Venues\Venue;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Str;

// Trạng thái sống của các phòng, giữ trong Redis (không lưu lâu dài): ai đang ở phòng nào, ai giữ
// ghế nào, màn chiếu đang phát gì. Người dùng tự gửi nhịp tim; quá hạn thì coi như đã rời phòng và
// ghế họ giữ tự trống.
final class TheaterRooms
{
    public const HEARTBEAT_SECONDS = 15;

    private const PRESENCE_TIMEOUT_SECONDS = 45;

    private const MAX_PUBLIC_INSTANCES = 50;

    private const PRIVATE_ROOM_TTL_SECONDS = 7 * 24 * 3600;

    private const ROOM_STATE_TTL_SECONDS = 24 * 3600;

    private const PRIVATE_CODE_LENGTH = 8;

    public function __construct(private readonly VenueCatalog $venues) {}

    public function venueFor(TheaterRoom $room): ?Venue
    {
        return $this->venues->find($room->venueKey);
    }

    public function exists(TheaterRoom $room): bool
    {
        if ($this->venueFor($room) === null) {
            return false;
        }

        if ($room->isPrivate()) {
            return (bool) Redis::exists($this->privateKey($room));
        }

        return (int) $room->instance <= self::MAX_PUBLIC_INSTANCES;
    }

    // Phòng công khai: giữ người dùng ở phòng họ đang ở, không thì vào phòng đầu tiên còn chỗ.
    public function assignPublicRoom(Venue $venue, int $userId): TheaterRoom
    {
        $firstWithSpace = null;
        for ($number = 1; $number <= self::MAX_PUBLIC_INSTANCES; $number++) {
            $room = TheaterRoom::publicInstance($venue, $number);
            if ($this->isMember($room, $userId)) {
                return $room;
            }
            if ($firstWithSpace === null && $this->aliveCount($room) < $venue->capacity()) {
                $firstWithSpace = $room;
            }
            if ($firstWithSpace !== null && $this->aliveCount($room) === 0) {
                break;
            }
        }

        return $firstWithSpace ?? TheaterRoom::publicInstance($venue, self::MAX_PUBLIC_INSTANCES);
    }

    public function openPrivateRoom(Venue $venue): TheaterRoom
    {
        $room = TheaterRoom::privateRoom($venue, Str::lower(Str::random(self::PRIVATE_CODE_LENGTH)));
        Redis::setex($this->privateKey($room), self::PRIVATE_ROOM_TTL_SECONDS, '1');

        return $room;
    }

    public function isFull(TheaterRoom $room, int $userId): bool
    {
        $venue = $this->venueFor($room);

        return $venue !== null && ! $this->isMember($room, $userId) && $this->aliveCount($room) >= $venue->capacity();
    }

    public function touch(TheaterRoom $room, int $userId): void
    {
        Redis::zadd($this->membersKey($room), time(), (string) $userId);
        Redis::expire($this->membersKey($room), self::ROOM_STATE_TTL_SECONDS);
        if ($room->isPrivate()) {
            Redis::expire($this->privateKey($room), self::PRIVATE_ROOM_TTL_SECONDS);
        }
    }

    public function leave(TheaterRoom $room, int $userId): void
    {
        Redis::zrem($this->membersKey($room), (string) $userId);
        $this->releaseSeatsOf($room, $userId);
        $this->stopSharesOf($room, $userId);
    }

    // Người rời phòng thì màn hình họ đang chia sẻ không còn nguồn: tắt các màn đang chiếu nó.
    public function stopSharesOf(TheaterRoom $room, int $userId): void
    {
        foreach ($this->screens($room) as $screenId => $state) {
            $playback = ScreenPlayback::fromArray($state);
            if ($playback->isShare() && $playback->setByUserId === $userId) {
                $this->setScreen($room, (string) $screenId, null);
            }
        }
    }

    public function aliveCount(TheaterRoom $room): int
    {
        return (int) Redis::zcount($this->membersKey($room), (string) $this->aliveSince(), '+inf');
    }

    // Tổng số người trong mọi phòng công khai của một kiểu không gian, cho sảnh.
    public function publicOccupancy(Venue $venue): int
    {
        $total = 0;
        for ($number = 1; $number <= self::MAX_PUBLIC_INSTANCES; $number++) {
            $count = $this->aliveCount(TheaterRoom::publicInstance($venue, $number));
            if ($count === 0) {
                break;
            }
            $total += $count;
        }

        return $total;
    }

    /** @return list<array{key: string, capacity: int, occupancy: int}> */
    public function venueSummaries(): array
    {
        return array_map(fn (Venue $venue) => [
            'key' => $venue->key(),
            'capacity' => $venue->capacity(),
            'occupancy' => $this->publicOccupancy($venue),
        ], $this->venues->all());
    }

    /** @return array<string, int> mã ghế → người đang ngồi */
    public function seats(TheaterRoom $room): array
    {
        $holders = Redis::hgetall($this->seatsKey($room)) ?: [];

        return array_map('intval', array_filter($holders, fn (string $userId) => $this->isMember($room, (int) $userId)));
    }

    public function claimSeat(TheaterRoom $room, string $seatId, int $userId): bool
    {
        $holder = Redis::hget($this->seatsKey($room), $seatId);
        if ($holder !== null && $holder !== false && (int) $holder !== $userId && $this->isMember($room, (int) $holder)) {
            return false;
        }

        $this->releaseSeatsOf($room, $userId, except: $seatId);
        Redis::hset($this->seatsKey($room), $seatId, (string) $userId);
        Redis::expire($this->seatsKey($room), self::ROOM_STATE_TTL_SECONDS);
        $this->broadcast($room, TheaterRoomEvent::SEAT_CHANGED, ['seatId' => $seatId, 'userId' => $userId]);

        return true;
    }

    public function releaseSeatsOf(TheaterRoom $room, int $userId, ?string $except = null): void
    {
        foreach (Redis::hgetall($this->seatsKey($room)) ?: [] as $seatId => $holder) {
            if ((int) $holder === $userId && (string) $seatId !== $except) {
                Redis::hdel($this->seatsKey($room), (string) $seatId);
                $this->broadcast($room, TheaterRoomEvent::SEAT_CHANGED, ['seatId' => (string) $seatId, 'userId' => null]);
                $this->clearSeatScreen($room, (string) $seatId);
            }
        }
    }

    // Rời một ghế có màn riêng: màn đó về trống cho người ngồi sau.
    private function clearSeatScreen(TheaterRoom $room, string $seatId): void
    {
        $screen = $this->venueFor($room)?->screenOfSeat($seatId);
        if ($screen !== null && $this->screenPlayback($room, $screen['id']) !== null) {
            $this->setScreen($room, $screen['id'], null);
        }
    }

    public function seatHolder(TheaterRoom $room, string $seatId): ?int
    {
        return $this->seats($room)[$seatId] ?? null;
    }

    /** @return array<string, array<string, mixed>> mã màn → trạng thái phát */
    public function screens(TheaterRoom $room): array
    {
        $states = Redis::hgetall($this->screensKey($room)) ?: [];

        return array_map(fn (string $json) => json_decode($json, true), $states);
    }

    public function screenPlayback(TheaterRoom $room, string $screenId): ?ScreenPlayback
    {
        $json = Redis::hget($this->screensKey($room), $screenId);

        return is_string($json) ? ScreenPlayback::fromArray(json_decode($json, true)) : null;
    }

    // Hiệu ứng trang trí không có trạng thái (rung ghế, đổi đèn): chỉ phát cho người đang ở phòng
    // lúc bấm, không cần nhớ lại cho người vào sau.
    public function triggerEffect(TheaterRoom $room, string $effect, int $userId): void
    {
        $this->broadcast($room, TheaterRoomEvent::EFFECT_TRIGGERED, ['effect' => $effect, 'byUserId' => $userId]);
    }

    public function setScreen(TheaterRoom $room, string $screenId, ?ScreenPlayback $playback): void
    {
        if ($playback === null) {
            Redis::hdel($this->screensKey($room), $screenId);
        } else {
            Redis::hset($this->screensKey($room), $screenId, json_encode($playback->toArray()));
            Redis::expire($this->screensKey($room), self::ROOM_STATE_TTL_SECONDS);
        }

        $this->broadcast($room, TheaterRoomEvent::SCREEN_CHANGED, ['screenId' => $screenId, 'state' => $playback?->toArray()]);
    }

    // Ghế và màn trả dạng object để phòng trống vẫn ra `{}` trong JSON, không thành `[]`.
    /** @return array{seats: object, screens: object, serverNow: int} */
    public function snapshot(TheaterRoom $room): array
    {
        return ['seats' => (object) $this->seats($room), 'screens' => (object) $this->screens($room), 'serverNow' => ScreenPlayback::nowMs()];
    }

    private function isMember(TheaterRoom $room, int $userId): bool
    {
        $lastSeen = Redis::zscore($this->membersKey($room), (string) $userId);

        return $lastSeen !== false && $lastSeen !== null && (int) $lastSeen >= $this->aliveSince();
    }

    private function aliveSince(): int
    {
        return time() - self::PRESENCE_TIMEOUT_SECONDS;
    }

    private function broadcast(TheaterRoom $room, string $eventName, array $payload): void
    {
        broadcast(new TheaterRoomEvent($room, $eventName, $payload));
    }

    private function membersKey(TheaterRoom $room): string
    {
        return "theater:room:{$room->id()}:members";
    }

    private function seatsKey(TheaterRoom $room): string
    {
        return "theater:room:{$room->id()}:seats";
    }

    private function screensKey(TheaterRoom $room): string
    {
        return "theater:room:{$room->id()}:screens";
    }

    private function privateKey(TheaterRoom $room): string
    {
        return "theater:private:{$room->id()}";
    }
}
