<?php

namespace App\Services\Zalo;

use App\Models\Conversation;
use App\Models\Inbox;
use App\Services\Conversations\GroupMembersService;
use App\Services\Conversations\RelayedTyping;

/**
 * Sự kiện `typing` của Zalo → "đang nhập…" của lõi (RelayedTyping). Zalo KHÔNG có sự
 * kiện "thôi gõ", nên mỗi lượt gõ bật kèm hẹn giờ tắt. Trong nhóm, người gõ được tra
 * theo `uid` thành viên.
 */
class TypingRelayService
{
    /** Dùng khi cấu hình thiếu; giá trị thật ở `config/zalo.php` → `typing_off_delay`. */
    public const DEFAULT_OFF_DELAY_SECONDS = 10;

    public function __construct(
        private readonly GroupMembersService $groupMembers,
        private readonly RelayedTyping $typing,
    ) {}

    /** @param array<int|string, mixed> $relayPayload */
    public function handle(Inbox $inbox, array $relayPayload): bool
    {
        $threadId = RelayEventParser::typingThreadId($relayPayload);
        $conversation = $threadId === null ? null : $this->conversationOf($inbox, $threadId);

        if ($conversation === null) {
            return false;
        }

        $memberId = RelayEventParser::typingGroupMemberId($relayPayload);

        // Chính tài khoản shop gõ trong nhóm (từ điện thoại) không phải khách đang gõ.
        if ($memberId !== null && $memberId === (string) $inbox->channel?->zalo_uid) {
            return false;
        }

        $this->typing->show($conversation, $this->offDelaySeconds(), $this->groupMemberOf($conversation, $memberId));

        return true;
    }

    public function offDelaySeconds(): int
    {
        return (int) config('zalo.typing_off_delay', self::DEFAULT_OFF_DELAY_SECONDS);
    }

    /**
     * Không tra được (danh bạ nhóm lỗi, người mới vào) thì rơi về hồ sơ của nhóm
     * như trước — vẫn báo có người gõ, chỉ thiếu tên.
     *
     * @return array{external_id: string, name: string, avatar: string|null}|null
     */
    private function groupMemberOf(Conversation $conversation, ?string $memberId): ?array
    {
        return $memberId === null ? null : $this->groupMembers->find($conversation, $memberId);
    }

    /** Không tự tạo hội thoại: gõ mà chưa từng nhắn thì không có gì để hiện. */
    private function conversationOf(Inbox $inbox, string $threadId): ?Conversation
    {
        $contactInbox = $inbox->contactInboxes()->where('source_id', $threadId)->first();

        if ($contactInbox === null) {
            return null;
        }

        return $contactInbox->conversations()->where('status', '!=', Conversation::STATUS_RESOLVED)->latest('id')->first()
            ?? $contactInbox->conversations()->latest('id')->first();
    }
}
