<?php

namespace App\Http\Controllers\Chat;

use App\Http\Controllers\Controller;
use App\Models\Conversation;
use App\Models\User;
use App\Services\Users\Friendships;
use App\Services\Users\Username;
use App\Services\Yona\YonaInboxes;
use App\Services\Yona\YonaRelay;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as HttpResponse;

// Link kết bạn của một người (/@{username}), cũng là đích của mã QR kết bạn: ai cũng mở
// được; người chưa đăng nhập được đưa đi đăng nhập/đăng ký rồi quay lại đúng trang này.
// Trang chỉ lộ tên, ảnh và @username, đúng những gì ô tìm người đã trả cho mọi người dùng.
class PersonLinksController extends Controller
{
    public const STATE_SELF = 'self';

    public function __construct(private readonly Friendships $friendships) {}

    public function show(Request $request, string $username): Response
    {
        $person = $this->findPerson($username);
        $viewer = $request->user();

        if (! $viewer instanceof User) {
            session()->put('url.intended', $request->fullUrl());
        }

        return Inertia::render('v3/views/people/FriendLink', [
            'username' => Username::normalize($username),
            'person' => $person === null ? null : [
                'name' => $person->availableName(),
                'username' => $person->username,
                'avatar_url' => $person->avatarUrl() ?: null,
                'avatar_seed' => "user:{$person->id}",
            ],
            'state' => $person === null || ! $viewer instanceof User ? null : $this->stateFor($viewer, $person),
            'mutual' => $person === null || ! $viewer instanceof User || $viewer->is($person) ? null : $this->friendships->mutualWith($viewer, $person->id),
        ]);
    }

    // Kết bạn, hoặc chấp nhận luôn nếu người kia đã mời mình trước.
    public function befriend(Request $request, string $username): HttpResponse
    {
        $viewer = $request->user();

        if ($viewer->username === null) {
            return $this->chooseUsernameFirst($username);
        }

        $person = $this->findPerson($username) ?? abort(404);
        $this->friendships->request($viewer, $person);

        return back();
    }

    // Mở hội thoại gần nhất với người này trong hộp thư, chưa từng nhắn thì mở khung soạn tin mới.
    public function message(Request $request, string $username, YonaInboxes $inboxes, YonaRelay $relay): HttpResponse
    {
        $viewer = $request->user();

        if ($viewer->username === null) {
            return $this->chooseUsernameFirst($username);
        }

        $person = $this->findPerson($username) ?? abort(404);
        abort_if($person->is($viewer), 422, __('friends.ERRORS.SELF'));

        $account = $inboxes->ensureFor($viewer)->account;
        $contactInbox = $relay->contactFor($account, $person) ?? abort(404);
        $latest = Conversation::query()
            ->where('contact_inbox_id', $contactInbox->id)
            ->latest('last_activity_at')
            ->first();

        // Hộp thư dùng bộ CSS khác trang này nên phải tải lại trọn trang.
        return Inertia::location($latest !== null
            ? "/app/accounts/{$account->id}/conversations/{$latest->display_id}"
            : "/app/accounts/{$account->id}/inbox/new?contact_id={$contactInbox->contact_id}");
    }

    private function findPerson(string $username): ?User
    {
        return User::query()->whereNotNull('username')->where('username', Username::normalize($username))->first();
    }

    private function stateFor(User $viewer, User $person): string
    {
        return $viewer->is($person) ? self::STATE_SELF : $this->friendships->stateWith($viewer, $person->id)['state'];
    }

    private function chooseUsernameFirst(string $username): HttpResponse
    {
        session()->put('url.intended', url('/@'.Username::normalize($username)));

        return Inertia::location(route('chat.welcome'));
    }
}
