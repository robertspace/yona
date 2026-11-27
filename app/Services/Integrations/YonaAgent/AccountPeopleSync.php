<?php

namespace App\Services\Integrations\YonaAgent;

use App\Models\Conversation;
use App\Models\User;
use App\Services\Users\Friendships;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Những người chủ máy có thể muốn giao quyền, gửi sang agent (`people.sync`) để giao chỉ bằng tên, kể cả cho
 * người chưa từng nhắn trợ lý: thành viên account của hộp thư, bạn bè của trợ lý và của người đang nhắn.
 * `id` đúng là `sender.id` mà InboundForwarder gửi cho người dùng Yona.
 */
class AccountPeopleSync
{
    private const REFRESH_SECONDS = 600;

    public function __construct(
        private readonly YonaAgentClient $client,
        private readonly Friendships $friendships,
    ) {}

    public function syncIfStale(Conversation $conversation, ?int $senderUserId): void
    {
        $account = $conversation->account;
        $this->syncScope("account:{$account->id}", fn () => $account->users()->orderBy('users.id')->get(['users.id', 'users.name']));

        foreach (array_unique(array_filter([$account->owner()?->id, $senderUserId])) as $userId) {
            $this->syncScope("friends:{$userId}", fn () => User::query()
                ->whereIn('id', $this->friendships->friendIds(User::query()->findOrFail($userId)))
                ->orderBy('id')
                ->get(['id', 'name']));
        }
    }

    // Lỗi đồng bộ không được chặn tin đang chuyển: lần sau thử lại.
    private function syncScope(string $scope, callable $users): void
    {
        $key = "yona-agent:people-synced:{$scope}";

        if (! Cache::add($key, true, self::REFRESH_SECONDS)) {
            return;
        }

        try {
            $people = collect($users())
                ->map(fn (User $user) => ['id' => (string) $user->id, 'name' => (string) $user->name])
                ->values()
                ->all();

            $this->client->call('people.sync', ['scope' => $scope, 'people' => $people]);
        } catch (Throwable $exception) {
            Cache::forget($key);
            Log::warning('[YonaAgent] people sync failed', ['scope' => $scope, 'error' => $exception->getMessage()]);
        }
    }
}
