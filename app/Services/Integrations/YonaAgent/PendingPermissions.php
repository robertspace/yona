<?php

namespace App\Services\Integrations\YonaAgent;

use Illuminate\Support\Facades\Cache;

/**
 * Yêu cầu xin quyền agent đang chờ trả lời trong từng hội thoại. Agent tự huỷ yêu cầu sau
 * 10 phút nên chỉ giữ chừng đó.
 */
class PendingPermissions
{
    private const TTL_SECONDS = 600;

    public function remember(string $conversationKey, string $requestId): void
    {
        Cache::put($this->cacheKey($conversationKey), $requestId, self::TTL_SECONDS);
    }

    public function find(string $conversationKey): ?string
    {
        $requestId = Cache::get($this->cacheKey($conversationKey));

        return is_string($requestId) ? $requestId : null;
    }

    public function forget(string $conversationKey): void
    {
        Cache::forget($this->cacheKey($conversationKey));
    }

    private function cacheKey(string $conversationKey): string
    {
        return "yona-agent:permission:{$conversationKey}";
    }
}
