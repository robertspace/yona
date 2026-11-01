<?php

namespace App\Services\Conversations;

use App\Jobs\Conversations\StopRelayedTypingJob;
use App\Models\Conversation;
use Illuminate\Support\Facades\Cache;

/**
 * "Đang nhập…" của người ở phía kênh (khách, hoặc người dùng Yona bên kia) hiện trong một
 * hội thoại, qua đúng ống dẫn TypingStatusManager mà widget dùng. Kênh thường không báo
 * "thôi gõ" còn FE chỉ tự tắt sau 30s, nên mỗi lượt bật đặt một dấu thời gian rồi hẹn job
 * tắt; job chỉ tắt khi dấu đó vẫn mới nhất, nên mỗi lượt gõ mới GIA HẠN cửa sổ chờ.
 *
 * Trong nhóm, liên hệ của hội thoại là cả nhóm nên người gõ đi kèm `groupMember`; dấu thời
 * gian tách theo thành viên để hai người cùng gõ không nuốt lượt tắt của nhau.
 */
class RelayedTyping
{
    private const STAMP_TTL_MINUTES = 5;

    /** @param  array{external_id: string, name: string, avatar: string|null}|null  $groupMember */
    public function show(Conversation $conversation, int $offAfterSeconds, ?array $groupMember = null): void
    {
        $stamp = (string) now()->getPreciseTimestamp(3);
        Cache::put(self::stampKey($conversation, $groupMember), $stamp, now()->addMinutes(self::STAMP_TTL_MINUTES));

        $this->toggle($conversation, 'on', $groupMember);
        StopRelayedTypingJob::dispatch($conversation, $stamp, $groupMember)->delay(now()->addSeconds($offAfterSeconds));
    }

    /**
     * Tắt ngay (vd tin của người đó vừa tới). Chỉ phát sự kiện khi đang hiện, để mỗi tin
     * nhóm không bắn "thôi gõ" tới mọi thành viên.
     *
     * @param  array{external_id: string, name: string, avatar: string|null}|null  $groupMember
     */
    public function hide(Conversation $conversation, ?array $groupMember = null): void
    {
        if (Cache::pull(self::stampKey($conversation, $groupMember)) !== null) {
            $this->toggle($conversation, 'off', $groupMember);
        }
    }

    /**
     * Người đó gõ tiếp sau khi job tắt được hẹn ⇒ đã có dấu mới hơn, để lượt sau tắt.
     *
     * @param  array{external_id: string, name: string, avatar: string|null}|null  $groupMember
     */
    public function hideIfLatest(Conversation $conversation, string $stamp, ?array $groupMember = null): void
    {
        if (Cache::get(self::stampKey($conversation, $groupMember)) === $stamp) {
            $this->hide($conversation, $groupMember);
        }
    }

    /** @param  array{external_id: string, name: string, avatar: string|null}|null  $groupMember */
    private function toggle(Conversation $conversation, string $status, ?array $groupMember): void
    {
        (new TypingStatusManager($conversation, $conversation->contact, ['typing_status' => $status], $groupMember))
            ->toggleTypingStatus();
    }

    /** @param  array{external_id: string, name: string, avatar: string|null}|null  $groupMember */
    private static function stampKey(Conversation $conversation, ?array $groupMember): string
    {
        $memberSuffix = $groupMember === null ? '' : ":{$groupMember['external_id']}";

        return "typing-in:{$conversation->id}{$memberSuffix}";
    }
}
