<?php

namespace App\Services\Conversations;

use App\Models\Conversation;
use App\Services\Notification\MarkConversationReadService;
use Carbon\CarbonInterface;

/**
 * Chủ hộp thư đã đọc một hội thoại ở NƠI KHÁC (ứng dụng của nền tảng, hoặc trả lời từ đó): đưa mốc
 * đã xem của Yona tới đúng điểm đó và dọn thông báo của hội thoại, như khi mở nó trong Yona.
 * Mốc chỉ tiến, không bao giờ lùi: tin đến sau điểm đã đọc vẫn là chưa đọc.
 */
final class OwnerRead
{
    public function __construct(private readonly ConversationSeenMark $seenMark) {}

    public function markReadThrough(Conversation $conversation, CarbonInterface $readAt): void
    {
        $seenAt = $conversation->agent_last_seen_at;

        if ($seenAt !== null && $seenAt->greaterThanOrEqualTo($readAt)) {
            return;
        }

        $account = $conversation->account;
        $owner = $account->owner();

        $this->seenMark->write($conversation, $readAt, $owner !== null && $conversation->assignee_id === $owner->id);

        (new MarkConversationReadService($owner, $account, $conversation))->perform();
    }
}
