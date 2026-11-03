<?php

namespace App\Jobs\Conversations;

use App\Jobs\ApplicationJob;
use App\Models\Conversation;
use App\Services\Channels\ChannelActionRegistry;
use Carbon\CarbonInterface;

/**
 * Báo "đã xem" sang phía bên kia. Nhóm phải phát tới từng thành viên nên không chạy
 * trong request mở hội thoại. Hỏng thì bỏ: lượt đọc sau mang mốc mới hơn.
 */
class RelayReadReceiptJob extends ApplicationJob
{
    public int $tries = 1;

    public int $timeout = 30;

    public function __construct(
        public readonly Conversation $conversation,
        public readonly CarbonInterface $seenAt,
    ) {
        $this->onQueue('high');
    }

    public function handle(): void
    {
        ChannelActionRegistry::readReceiptsFor($this->conversation->inbox)?->relaySeen($this->conversation, $this->seenAt);
    }
}
