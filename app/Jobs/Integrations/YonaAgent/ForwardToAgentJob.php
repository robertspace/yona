<?php

namespace App\Jobs\Integrations\YonaAgent;

use App\Jobs\ApplicationJob;
use App\Models\Conversation;
use App\Models\Message;
use App\Services\Integrations\YonaAgent\InboundForwarder;

// Agent tự chặn nonce lặp nên thử lại an toàn; lỗi mạng tạm thời thì đợi rồi gửi lại.
// Tin kèm tệp chạy ở hàng `media`: tải tệp lên agent có thể mất cả phút, không được giữ
// worker của hàng tin nhắn.
class ForwardToAgentJob extends ApplicationJob
{
    public int $tries = 3;

    public function __construct(
        public readonly int $conversationId,
        public readonly int $messageId,
        bool $carriesFiles = false,
    ) {
        $this->onQueue($carriesFiles ? 'media' : 'high');
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return [5, 30];
    }

    public function handle(InboundForwarder $forwarder): void
    {
        $conversation = Conversation::query()->find($this->conversationId);
        $message = Message::query()->with('sender')->find($this->messageId);

        if ($conversation === null || $message === null
            || ! in_array($message->conversation_id, [$conversation->id, $conversation->thread_conversation_id], true)) {
            return;
        }

        $forwarder->forward($conversation, $message);
    }
}
