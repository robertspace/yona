<?php

namespace App\Http\Controllers\WebApi;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Theater\ScreenPlayback;
use App\Services\Theater\TheaterMedia;
use App\Services\Theater\TheaterRoom;
use App\Services\Theater\TheaterRooms;
use App\Services\Theater\VenueCatalog;
use App\Services\Theater\Venues\Venue;
use App\Services\Theater\YoutubeVideoId;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

// Các thao tác máy chủ phải quyết trong một phòng: có mặt, giữ ghế, điều khiển màn chiếu.
final class TheaterRoomsController extends Controller
{
    private const SCREEN_ACTIONS = ['play', 'share', 'pause', 'resume', 'stop'];

    public function __construct(
        private readonly TheaterRooms $rooms,
        private readonly VenueCatalog $venues,
        private readonly TheaterMedia $media,
    ) {}

    public function venues(): JsonResponse
    {
        return response()->json(['venues' => $this->rooms->venueSummaries()]);
    }

    public function openPrivateRoom(string $venueKey): JsonResponse
    {
        $venue = $this->venues->find($venueKey) ?? abort(404);
        $room = $this->rooms->openPrivateRoom($venue);

        return response()->json(['code' => $room->privateCode()]);
    }

    public function heartbeat(Request $request, string $roomId): JsonResponse
    {
        $room = $this->existingRoom($roomId);
        $this->rooms->touch($room, $this->user($request)->id);

        return response()->json(['serverNow' => ScreenPlayback::nowMs()]);
    }

    public function leave(Request $request, string $roomId): Response
    {
        $this->rooms->leave($this->existingRoom($roomId), $this->user($request)->id);

        return response()->noContent();
    }

    // Vé vào thoại của phòng (mic + chia sẻ màn hình); null khi Yona chưa cấu hình nhà cung cấp media.
    public function mediaTicket(Request $request, string $roomId): JsonResponse
    {
        [$room, $venue] = $this->memberRoom($request, $roomId);

        return response()->json(['ticket' => $this->media->ticket($room, $venue, $this->user($request))?->toArray()]);
    }

    public function claimSeat(Request $request, string $roomId, string $seatId): Response
    {
        [$room, $venue] = $this->memberRoom($request, $roomId);
        abort_unless($venue->hasSeat($seatId), 404);
        abort_unless($this->rooms->claimSeat($room, $seatId, $this->user($request)->id), 409);

        return response()->noContent();
    }

    public function releaseSeat(Request $request, string $roomId): Response
    {
        [$room] = $this->memberRoom($request, $roomId);
        $this->rooms->releaseSeatsOf($room, $this->user($request)->id);

        return response()->noContent();
    }

    public function controlScreen(Request $request, string $roomId, string $screenId): JsonResponse
    {
        [$room, $venue] = $this->memberRoom($request, $roomId);
        $screen = $venue->findScreen($screenId) ?? abort(404);
        $userId = $this->user($request)->id;

        if ($screen['kind'] === Venue::SCREEN_PERSONAL) {
            abort_unless($this->rooms->seatHolder($room, $screen['seatId']) === $userId, 403);
        }

        $validated = $request->validate([
            'action' => ['required', Rule::in(self::SCREEN_ACTIONS)],
            'url' => ['required_if:action,play', 'nullable', 'string', 'max:500'],
        ]);

        $current = $this->rooms->screenPlayback($room, $screenId);
        $playback = match ($validated['action']) {
            'play' => ScreenPlayback::start(YoutubeVideoId::from((string) $validated['url']) ?? abort(422), $userId),
            'share' => $this->media->isAvailable() ? ScreenPlayback::share($userId) : abort(422),
            'pause' => $current?->pause($userId),
            'resume' => $current?->resume($userId),
            'stop' => null,
        };

        $this->rooms->setScreen($room, $screenId, $playback);

        return response()->json(['state' => $playback?->toArray(), 'serverNow' => ScreenPlayback::nowMs()]);
    }

    private function existingRoom(string $roomId): TheaterRoom
    {
        $room = TheaterRoom::parse($roomId) ?? abort(404);
        abort_unless($this->rooms->exists($room), 404);

        return $room;
    }

    /** @return array{TheaterRoom, Venue} */
    private function memberRoom(Request $request, string $roomId): array
    {
        $room = $this->existingRoom($roomId);
        $this->rooms->touch($room, $this->user($request)->id);

        return [$room, $this->rooms->venueFor($room)];
    }

    private function user(Request $request): User
    {
        return $request->user();
    }
}
