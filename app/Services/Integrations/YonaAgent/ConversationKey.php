<?php

namespace App\Services\Integrations\YonaAgent;

use App\Models\Conversation;

/**
 * Id hội thoại bên agent: `{account_id}:{display_id}` của hội thoại trong hộp thư có bot
 * (với nhóm là dòng của hộp thư đó), để câu trả lời quay về đúng chỗ.
 */
final class ConversationKey
{
    public static function of(Conversation $conversation): string
    {
        return "{$conversation->account_id}:{$conversation->display_id}";
    }

    public static function resolve(string $key): ?Conversation
    {
        if (preg_match('/\A(\d+):(\d+)\z/', $key, $parts) !== 1) {
            return null;
        }

        return Conversation::query()
            ->where('account_id', (int) $parts[1])
            ->where('display_id', (int) $parts[2])
            ->first();
    }
}
