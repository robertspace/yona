<?php

namespace App\Services\Zalo;

use App\Models\Channel\Zalo;
use App\Models\Conversation;
use App\Services\Channels\ChannelReadReceipts;
use Carbon\CarbonInterface;

/**
 * Chủ tài khoản đọc hội thoại trong Yona thì báo "đã xem" sang Zalo (`sendSeenEvent` của zca-js),
 * để ứng dụng Zalo cũng hết chấm chưa đọc. Chỉ cần vài tin đến mới nhất: Zalo hiểu "đã xem" theo hội thoại.
 * Zalo không cho biết ai đã đọc tin mình gửi theo danh sách người đọc nên `readersOf` luôn rỗng.
 */
class ZaloReadReceipts implements ChannelReadReceipts
{
    private const MESSAGES_PER_RECEIPT = 5;

    private const ZCA_FIELDS = ['msgId', 'cliMsgId', 'uidFrom', 'msgType', 'ts'];

    public function __construct(private readonly ZaloBridgeClient $bridge) {}

    public function relaySeen(Conversation $conversation, CarbonInterface $seenAt): void
    {
        $channel = $conversation->inbox->channel;

        if (! $channel instanceof Zalo || ! $channel->isConnected()) {
            return;
        }

        $messages = $conversation->messagesNewestFirst()
            ->incoming()
            ->where('created_at', '<=', $seenAt)
            ->limit(self::MESSAGES_PER_RECEIPT)
            ->get(['id', 'content_attributes'])
            ->map(fn ($message) => array_intersect_key((array) ($message->content_attributes['zca_message'] ?? []), array_flip(self::ZCA_FIELDS)))
            ->filter(fn (array $snapshot) => filled($snapshot['msgId'] ?? null) && filled($snapshot['cliMsgId'] ?? null) && filled($snapshot['uidFrom'] ?? null))
            ->values()
            ->all();

        if ($messages === []) {
            return;
        }

        $this->bridge->sendSeen([
            'connection_id' => $channel->connectionId(),
            'thread_id' => $channel->threadIdOf($conversation),
            'thread_type' => $channel->threadTypeOf($conversation),
            'messages' => $messages,
        ]);
    }

    public function readersOf(Conversation $conversation): array
    {
        return [];
    }
}
