<?php

namespace App\Services\Yona;

use App\Events\DomainEvent;
use App\Events\EventType;
use App\Models\Channel\Yona;
use App\Models\Conversation;
use App\Models\User;
use App\Services\Channels\ChannelReadReceipts;
use App\Services\Messaging\MessageReceiptService;
use Carbon\CarbonInterface;

/**
 * "Đã xem" giữa người dùng Yona. Mỗi người đã có mốc đọc của riêng mình
 * (`agent_last_seen_at` trên dòng hội thoại của họ), nên không lưu gì thêm: người
 * đọc bên kia là chủ dòng hội thoại tương ứng, mốc của họ là mốc trên dòng đó.
 *
 * 1-1: tin mình gửi lên tick "đã xem" và ảnh người kia nằm dưới tin cuối họ đã đọc.
 * Nhóm: ảnh từng thành viên nằm dưới tin cuối người đó đã đọc.
 * Hội thoại người lạ còn chờ chấp nhận thì không báo đã xem, như thư mục tin chờ.
 */
class YonaReadReceipts implements ChannelReadReceipts
{
    // Mỗi lượt đọc phát tới mọi thành viên khác: nhóm đông hơn thì chỉ thấy khi mở hội thoại.
    private const REALTIME_GROUP_LIMIT = 50;

    public function __construct(
        private readonly YonaRelay $relay,
        private readonly YonaInboxes $inboxes,
        private readonly MessageReceiptService $receipts,
    ) {}

    public function relaySeen(Conversation $conversation, CarbonInterface $seenAt): void
    {
        $reader = $this->inboxes->ownerOf($conversation->inbox);

        if ($reader === null || $conversation->status === Conversation::STATUS_PENDING) {
            return;
        }

        if ($conversation->isThreadView()) {
            $views = $this->relay->otherMemberViews($conversation);

            if ($views->count() <= self::REALTIME_GROUP_LIMIT) {
                $views->each(fn (Conversation $view) => $this->announce($view, $this->userReader($reader, $seenAt)));
            }

            return;
        }

        $counterpartInbox = $this->relay->counterpartInbox($conversation);
        $target = $counterpartInbox === null ? null : $this->relay->conversationWith($counterpartInbox, $reader);

        if ($target === null) {
            return;
        }

        $this->receipts->applyUpTo($counterpartInbox, Yona::contactSourceIdFor($reader->id), $seenAt, MessageReceiptService::READ);
        $this->announce($target, $this->contactReader($target, $reader, $seenAt));
    }

    public function readersOf(Conversation $conversation): array
    {
        if ($conversation->isThreadView()) {
            return $this->relay->otherMemberViews($conversation)
                ->load('threadMembership.user')
                ->filter(fn (Conversation $view) => $view->agent_last_seen_at !== null && $view->threadMembership?->user !== null)
                ->map(fn (Conversation $view) => $this->userReader($view->threadMembership->user, $view->agent_last_seen_at))
                ->values()
                ->all();
        }

        $counterpart = $this->relay->counterpartOf($conversation);
        $owner = $this->inboxes->ownerOf($conversation->inbox);
        $counterpartInbox = $counterpart === null ? null : $this->inboxes->ensureFor($counterpart);
        $theirs = $counterpartInbox === null || $owner === null ? null : $this->relay->conversationWith($counterpartInbox, $owner);

        if ($theirs?->agent_last_seen_at === null || $theirs->status === Conversation::STATUS_PENDING) {
            return [];
        }

        return [$this->contactReader($conversation, $counterpart, $theirs->agent_last_seen_at)];
    }

    /** @param array{key: string, name: string, avatar: string|null, avatar_seed: string|null, seen_at: int} $reader */
    private function announce(Conversation $conversation, array $reader): void
    {
        DomainEvent::dispatch(EventType::CONVERSATION_READ_BY, ['conversation' => $conversation, 'reader' => $reader]);
    }

    /**
     * Thành viên nhóm, cùng định danh và avatar với `content_attributes.sender` của tin nhóm.
     *
     * @return array{key: string, name: string, avatar: string|null, avatar_seed: string|null, seen_at: int}
     */
    private function userReader(User $user, CarbonInterface $seenAt): array
    {
        return [
            'key' => Yona::contactSourceIdFor($user->id),
            'name' => $user->availableName(),
            'avatar' => $user->avatarUrl() ?: null,
            'avatar_seed' => 'user:'.$user->id,
            'seen_at' => $seenAt->getTimestamp(),
        ];
    }

    /**
     * Người bên kia của hội thoại 1-1, hiện như liên hệ của hội thoại trong hộp thư người xem.
     *
     * @return array{key: string, name: string, avatar: string|null, avatar_seed: string|null, seen_at: int}
     */
    private function contactReader(Conversation $conversation, User $reader, CarbonInterface $seenAt): array
    {
        $contact = $conversation->contact;

        return [
            'key' => Yona::contactSourceIdFor($reader->id),
            'name' => $contact?->name ?: $reader->availableName(),
            'avatar' => $contact?->avatarUrl() ?: null,
            'avatar_seed' => $contact === null ? 'user:'.$reader->id : 'contact:'.$contact->id,
            'seen_at' => $seenAt->getTimestamp(),
        ];
    }
}
