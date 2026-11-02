<?php

namespace App\Jobs\Integrations\YonaAgent;

use App\Jobs\ApplicationJob;
use App\Models\Conversation;
use App\Models\Message;
use App\Services\Integrations\YonaAgent\AgentRefused;
use App\Services\Integrations\YonaAgent\InboundForwarder;
use DateTimeInterface;

// Agent chạy trên máy riêng nên có lúc tắt hoặc đang khởi động lại: tin được giữ và gửi lại tới
// khi agent sống lại (tối đa RETRY_HOURS). Agent nhận theo `clientMessageId` nên gửi lại không bị
// trùng. Lỗi không phải do agent vắng mặt (tin sai, bị từ chối) thì dừng ngay, không thử lại.
// Tin kèm tệp chạy ở hàng `media`: agent tự tải tệp có thể mất cả phút, không được giữ worker của
// hàng tin nhắn.
class ForwardToAgentJob extends ApplicationJob
{
    private const RETRY_HOURS = 12;

    public function __construct(
        public readonly int $conversationId,
        public readonly int $messageId,
        bool $carriesFiles = false,
    ) {
        $this->onQueue($carriesFiles ? 'media' : 'high');
    }

    public function retryUntil(): DateTimeInterface
    {
        return now()->addHours(self::RETRY_HOURS);
    }

    /** @return list<int> lần cuối lặp lại cho các lần sau */
    public function backoff(): array
    {
        return [5, 30, 60, 120, 300, 600];
    }

    public function handle(InboundForwarder $forwarder): void
    {
        $conversation = Conversation::query()->find($this->conversationId);
        $message = Message::query()->with('sender')->find($this->messageId);

        if ($conversation === null || $message === null
            || ! in_array($message->conversation_id, [$conversation->id, $conversation->thread_conversation_id], true)) {
            return;
        }

        try {
            $forwarder->forward($conversation, $message);
        } catch (AgentRefused $refused) {
            $this->fail($refused);
        }
    }
}
