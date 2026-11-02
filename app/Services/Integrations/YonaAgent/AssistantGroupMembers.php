<?php

namespace App\Services\Integrations\YonaAgent;

use App\Models\Channel\Yona;
use App\Models\Conversation;
use App\Services\Channels\ChannelActionRegistry;

/**
 * Những người trợ lý nhắc tên được trong một hội thoại nhóm, theo danh bạ nhóm của kênh
 * (trừ chính trợ lý). Agent nhận tên để biết viết `@Tên` thế nào; câu trả lời của agent
 * dùng họ làm ứng viên để `@Tên` thành nhắc tên thật.
 */
class AssistantGroupMembers
{
    /** Nhóm theo kênh của hộp thư (nhóm Yona, nhóm Zalo, nhóm Messenger…), không chỉ nhóm của Yona. */
    public function isGroup(Conversation $conversation): bool
    {
        return ChannelActionRegistry::groupMembersFor($conversation->inbox)?->isGroup($conversation) === true;
    }

    /** Định danh của trợ lý trong hội thoại này: tài khoản của hộp thư trên kênh đó. */
    public function assistantId(Conversation $conversation): ?string
    {
        $directory = ChannelActionRegistry::groupMembersFor($conversation->inbox);
        $owner = $conversation->account->owner();

        return $directory?->selfId($conversation) ?? ($owner === null ? null : Yona::contactSourceIdFor($owner->id));
    }

    /** @return list<array{external_id: string, name: string}> */
    public function of(Conversation $conversation): array
    {
        $directory = ChannelActionRegistry::groupMembersFor($conversation->inbox);

        if ($directory === null || ! $directory->isGroup($conversation)) {
            return [];
        }

        $assistantId = $this->assistantId($conversation);

        return collect($directory->members($conversation))
            ->reject(fn (array $member) => $member['external_id'] === $assistantId)
            ->map(fn (array $member) => ['external_id' => $member['external_id'], 'name' => $member['name']])
            ->values()
            ->all();
    }

    /**
     * Chỉ những người có `@Tên` trong nội dung, vì mỗi tin neo được số mục nhắc tên giới hạn.
     *
     * @return list<array{external_id: string, name: string}>
     */
    public function mentionedIn(Conversation $conversation, string $content): array
    {
        if (! str_contains($content, '@')) {
            return [];
        }

        return array_values(array_filter(
            $this->of($conversation),
            fn (array $member) => str_contains($content, '@'.$member['name']),
        ));
    }
}
