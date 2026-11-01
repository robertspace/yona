<?php

namespace App\Jobs\Conversations;

use App\Jobs\ApplicationJob;
use App\Models\Conversation;
use App\Services\Conversations\RelayedTyping;

// Tắt "đang nhập…" khi người bên kia im vài giây. Cùng hàng đợi `critical` với
// ActionCableBroadcastJob: trễ ở đây là người dùng nhìn thấy ngay.
class StopRelayedTypingJob extends ApplicationJob
{
    /** @param  array{external_id: string, name: string, avatar: string|null}|null  $groupMember */
    public function __construct(
        public readonly Conversation $conversation,
        public readonly string $stamp,
        public readonly ?array $groupMember = null,
    ) {
        $this->onQueue('critical');
    }

    public function handle(RelayedTyping $typing): void
    {
        $typing->hideIfLatest($this->conversation, $this->stamp, $this->groupMember);
    }
}
