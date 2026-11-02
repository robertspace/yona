<?php

namespace App\Services\Yona;

use App\Models\Channel\Yona;
use App\Models\Conversation;
use App\Models\YonaGroup;
use App\Models\YonaGroupMember;
use App\Services\Channels\ChannelGroupMembers;

// Danh bạ nhóm Yona đọc thẳng từ DB: dòng của thành viên hoặc hội thoại gốc của nhóm.
class YonaGroupMembers implements ChannelGroupMembers
{
    public function __construct(private readonly YonaContactProfiles $profiles) {}

    public function isGroup(Conversation $conversation): bool
    {
        return $this->groupOf($conversation) !== null;
    }

    public function selfId(Conversation $conversation): ?string
    {
        $owner = $conversation->account?->owner();

        return $owner === null ? null : Yona::contactSourceIdFor($owner->id);
    }

    public function members(Conversation $conversation): array
    {
        return $this->groupOf($conversation)?->activeMembers()->with('user')->get()
            ->map(fn (YonaGroupMember $member) => $this->profiles->groupMemberOf($member->user))
            ->values()
            ->all() ?? [];
    }

    private function groupOf(Conversation $conversation): ?YonaGroup
    {
        return YonaGroup::query()
            ->where('conversation_id', $conversation->thread_conversation_id ?? $conversation->id)
            ->first();
    }
}
