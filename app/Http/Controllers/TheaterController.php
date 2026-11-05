<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\User;
use App\Services\Theater\TheaterMedia;
use App\Services\Theater\TheaterPerson;
use App\Services\Theater\TheaterRoom;
use App\Services\Theater\TheaterRooms;
use App\Services\Theater\VenueCatalog;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

// Yona Theater: sảnh chọn không gian và màn một phòng 3D.
final class TheaterController extends Controller
{
    public function __construct(
        private readonly VenueCatalog $venues,
        private readonly TheaterRooms $rooms,
        private readonly TheaterMedia $media,
    ) {}

    public function index(Request $request, Account $account): Response
    {
        /** @var User $user */
        $user = $request->user();

        return Inertia::render('theater/Lobby', ['venues' => $this->rooms->venueSummaries(), 'me' => TheaterPerson::of($user)]);
    }

    public function show(Request $request, Account $account, string $venueKey, ?string $code = null): Response
    {
        $venue = $this->venues->find($venueKey) ?? abort(404);
        /** @var User $user */
        $user = $request->user();

        $room = $code === null ? $this->rooms->assignPublicRoom($venue, $user->id) : TheaterRoom::privateRoom($venue, $code);
        abort_unless($this->rooms->exists($room), 404);
        abort_if($this->rooms->isFull($room, $user->id), 409);

        $this->rooms->touch($room, $user->id);

        return Inertia::render('theater/Room', [
            'room' => [
                'id' => $room->id(),
                'channel' => $room->channelName(),
                'isPrivate' => $room->isPrivate(),
                'inviteUrl' => $room->isPrivate() ? url("/app/accounts/{$account->id}/theater/{$venue->key()}/{$room->privateCode()}") : null,
                'heartbeatSeconds' => TheaterRooms::HEARTBEAT_SECONDS,
                'hasVoice' => $this->media->isAvailable(),
            ],
            'venue' => $venue->layout(),
            'snapshot' => $this->rooms->snapshot($room),
            'me' => TheaterPerson::of($user),
        ]);
    }
}
