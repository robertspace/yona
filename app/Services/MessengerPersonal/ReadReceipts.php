<?php

namespace App\Services\MessengerPersonal;

use App\Models\Conversation;
use App\Services\Channels\ChannelReadReceipts;
use Carbon\CarbonInterface;

/**
 * Chủ tài khoản đọc hội thoại trong Yona thì đánh dấu đã đọc bên Messenger (sidecar `POST /messages/read`),
 * để ứng dụng Messenger cũng hết chấm chưa đọc. Messenger đánh dấu theo hội thoại nên mốc `$seenAt` không cần dùng.
 * Danh sách người đã đọc tin mình gửi do luồng biên nhận riêng lo, nên `readersOf` luôn rỗng.
 */
class ReadReceipts implements ChannelReadReceipts
{
    public function __construct(private readonly OutboundActions $actions) {}

    public function relaySeen(Conversation $conversation, CarbonInterface $seenAt): void
    {
        $this->actions->markRead($conversation);
    }

    public function readersOf(Conversation $conversation): array
    {
        return [];
    }
}
