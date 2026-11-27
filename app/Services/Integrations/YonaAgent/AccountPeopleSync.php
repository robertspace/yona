<?php

namespace App\Services\Integrations\YonaAgent;

use App\Models\Account;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Thành viên của account gửi sang agent (`people.sync`), để chủ máy giao quyền chỉ bằng tên, kể cả cho người
 * chưa từng nhắn trợ lý. `id` đúng là `sender.id` mà InboundForwarder gửi cho người dùng Yona.
 */
class AccountPeopleSync
{
    private const REFRESH_SECONDS = 600;

    public function __construct(private readonly YonaAgentClient $client) {}

    // Lỗi đồng bộ không được chặn tin đang chuyển: lần sau thử lại.
    public function syncIfStale(Account $account): void
    {
        $key = "yona-agent:people-synced:{$account->id}";

        if (! Cache::add($key, true, self::REFRESH_SECONDS)) {
            return;
        }

        try {
            $people = $account->users()->orderBy('users.id')->get(['users.id', 'users.name'])
                ->map(fn ($user) => ['id' => (string) $user->id, 'name' => (string) $user->name])
                ->values()
                ->all();

            $this->client->call('people.sync', ['scope' => "account:{$account->id}", 'people' => $people]);
        } catch (Throwable $exception) {
            Cache::forget($key);
            Log::warning('[YonaAgent] people sync failed', ['account' => $account->id, 'error' => $exception->getMessage()]);
        }
    }
}
