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
use App\Services\Theater\YoutubeSearch;
use App\Services\Theater\YoutubeTitles;
use App\Services\Theater\YoutubeVideoId;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

// Các thao tác máy chủ phải quyết trong một phòng: có mặt, giữ ghế, điều khiển màn chiếu.
final class TheaterRoomsController extends Controller
{
    private const SCREEN_ACTIONS = ['play', 'queue', 'share', 'pause', 'resume', 'seek', 'next', 'jump', 'remove', 'prioritize', 'clear', 'stop'];

    // Hiệu ứng trang trí phòng, ai cũng bấm được, không cần quyền chủ phòng: rung ghế, đổi đèn.
    private const ROOM_EFFECTS = ['shake', 'lights'];

    // Video dài nhất YouTube cho phép là 12 giờ.
    private const MAX_SEEK_SECONDS = 43200;

    public function __construct(
        private readonly TheaterRooms $rooms,
        private readonly VenueCatalog $venues,
        private readonly TheaterMedia $media,
        private readonly YoutubeTitles $titles,
        private readonly YoutubeSearch $search,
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

    public function triggerEffect(Request $request, string $roomId): Response
    {
        [$room] = $this->memberRoom($request, $roomId);
        $validated = $request->validate(['effect' => ['required', Rule::in(self::ROOM_EFFECTS)]]);
        $this->rooms->triggerEffect($room, $validated['effect'], $this->user($request)->id);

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
            'url' => ['nullable', 'string', 'max:500'],
            // Playlist được máy khách bung ra thành danh sách mã video.
            'videoIds' => ['nullable', 'array', 'min:1', 'max:'.ScreenPlayback::MAX_QUEUE],
            'videoIds.*' => ['string', 'regex:/^[A-Za-z0-9_-]{11}$/'],
            'seconds' => ['required_if:action,seek', 'nullable', 'numeric', 'min:0', 'max:'.self::MAX_SEEK_SECONDS],
            'index' => ['required_if:action,jump', 'nullable', 'integer', 'min:0'],
            'indexes' => ['required_if:action,remove,prioritize', 'nullable', 'array', 'min:1', 'max:'.ScreenPlayback::MAX_QUEUE],
            'indexes.*' => ['integer', 'min:0'],
            // Chuyển video khi hết: chỉ chuyển nếu màn vẫn đang ở video đó, để nhiều máy cùng báo hết chỉ chuyển một lần.
            'after' => ['nullable', 'integer'],
        ]);

        $current = $this->rooms->screenPlayback($room, $screenId);
        $playback = match ($validated['action']) {
            'play' => $this->playNow($this->requestedVideos($validated), $userId, $current),
            'queue' => $current?->enqueue($this->requestedVideos($validated)) ?? $this->playNow($this->requestedVideos($validated), $userId, null),
            'share' => $this->media->isAvailable() ? ScreenPlayback::share($userId, $current->queue ?? []) : abort(422),
            'pause' => $current?->pause($userId),
            'resume' => $current?->resume($userId),
            'seek' => $current?->seekTo((float) $validated['seconds'], $userId),
            'next' => isset($validated['after']) && $current?->startedAtMs !== (int) $validated['after'] ? $current : $current?->advance($userId),
            'jump' => $current?->playFromQueue((int) $validated['index'], $userId),
            'remove' => $current?->removeFromQueue(array_map('intval', $validated['indexes'])),
            'prioritize' => $current?->prioritize(array_map('intval', $validated['indexes'])),
            'clear' => $current?->clearQueue(),
            'stop' => null,
        };
        // Điền tên còn thiếu cho video đang chiếu và cả hàng chờ (tên đã nhớ thì không tra lại).
        $untitled = $playback?->untitledVideoIds() ?? [];
        if ($untitled !== []) {
            $playback = $playback->withTitles($this->titles->of($untitled));
        }

        if ($playback?->toArray() !== $current?->toArray()) {
            $this->rooms->setScreen($room, $screenId, $playback);
        }

        return response()->json(['state' => $playback?->toArray(), 'serverNow' => ScreenPlayback::nowMs()]);
    }

    /** @return list<array{videoId: string, title: ?string}> */
    private function requestedVideos(array $validated): array
    {
        if (isset($validated['videoIds'])) {
            return array_map(fn (string $videoId) => ['videoId' => $videoId, 'title' => null], array_values($validated['videoIds']));
        }

        // Không phải link hay mã video thì coi là tên bài, tìm trên YouTube và lấy video đầu.
        $input = (string) ($validated['url'] ?? '');
        $videoId = YoutubeVideoId::from($input);
        $video = match (true) {
            $videoId !== null => ['videoId' => $videoId, 'title' => null],
            preg_match('~^\w+://~', trim($input)) === 1 => null,
            default => $this->search->firstVideo($input),
        };

        return [$video ?? abort(422)];
    }

    // Chiếu ngay video đầu; các video còn lại (playlist) đứng đầu hàng chờ, trước hàng chờ cũ.
    /** @param list<array{videoId: string, title: ?string}> $videos */
    private function playNow(array $videos, int $userId, ?ScreenPlayback $current): ScreenPlayback
    {
        return ScreenPlayback::start($videos[0], $userId, [...array_slice($videos, 1), ...($current->queue ?? [])]);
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
