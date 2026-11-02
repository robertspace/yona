<?php

namespace App\Services\Channels;

use App\Models\Conversation;
use Carbon\CarbonInterface;

/**
 * "Đã xem" giữa hai phía của một hội thoại (docs/channel-capabilities.md §2.2
 * `outbound_read_receipt`, §2.3 `event_seen`): báo cho phía bên kia khi chủ hộp thư
 * đọc tới một mốc, và cho biết những ai bên kia đã đọc tới đâu.
 *
 * Lõi chỉ hỏi `Inbox::supports(Capability::OutboundReadReceipt)` rồi gọi qua contract
 * này; người đọc là ai, mốc lưu ở đâu là việc của driver.
 */
interface ChannelReadReceipts
{
    /** Chủ hộp thư của `$conversation` vừa đọc tới `$seenAt`. */
    public function relaySeen(Conversation $conversation, CarbonInterface $seenAt): void;

    /**
     * Những người khác trong hội thoại và mốc họ đã đọc tới. `seen_at` là giây Unix.
     *
     * @return list<array{key: string, name: string, avatar: string|null, avatar_seed: string|null, seen_at: int}>
     */
    public function readersOf(Conversation $conversation): array;
}
