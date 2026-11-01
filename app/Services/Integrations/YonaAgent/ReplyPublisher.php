<?php

namespace App\Services\Integrations\YonaAgent;

use App\Builders\Messages\MessageBuilder;
use App\Services\Conversations\TypingStatusManager;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Sự kiện agent → tin trong hội thoại Yona, đăng dưới tên chủ hộp thư có bot (trợ lý).
 * Agent dựng trước một tin "Working…" rồi sửa dần; Yona không sửa tin đã gửi được, nên lúc
 * đó trợ lý chỉ hiện "đang nhập…", còn tin đã xong (`working: false`) được đăng, mỗi
 * `messageId` một lần.
 */
class ReplyPublisher
{
    private const REPLY_EVENTS = ['message.created', 'message.updated'];

    private const POSTED_TTL_DAYS = 7;

    private const TYPING_REFRESH_SECONDS = 5;

    public function __construct(
        private readonly PendingPermissions $pendingPermissions,
        private readonly AssistantGroupMembers $groupMembers,
        private readonly ReplyAttachments $attachments,
    ) {}

    /** @param  array<string, mixed>  $event */
    public function publish(array $event): void
    {
        $reply = (array) ($event['data'] ?? []);

        if (! in_array($event['type'] ?? null, self::REPLY_EVENTS, true) || ($reply['fromAgent'] ?? false) !== true) {
            return;
        }

        if (($reply['working'] ?? false) !== false) {
            $this->showWorking((string) ($reply['conversationId'] ?? ''));

            return;
        }

        $permission = is_array($reply['permission'] ?? null) ? $reply['permission'] : null;

        // Yêu cầu xin quyền đã có câu trả lời: chỉ là bản cập nhật của tin đã đăng.
        if ($permission !== null && filled($permission['answer'] ?? null)) {
            return;
        }

        $key = (string) ($reply['conversationId'] ?? '');
        $messageId = (string) ($reply['messageId'] ?? '');
        $conversation = ConversationKey::resolve($key);
        $assistant = $conversation?->account->owner();

        if ($conversation === null || $assistant === null || $messageId === '') {
            Log::warning('[YonaAgent] reply has no conversation to land in', ['conversation' => $key, 'message' => $messageId]);

            return;
        }

        if (! $conversation->inbox->activeBot()) {
            return;
        }

        $locale = $conversation->account->locale;
        $content = $permission !== null
            ? __('yona_agent.PERMISSION_REQUEST', [
                'description' => (string) ($permission['description'] ?? $permission['toolName'] ?? ''),
                'preview' => (string) ($permission['inputPreview'] ?? ''),
            ], $locale)
            : (string) ($reply['text'] ?? '');

        $files = $permission === null && is_array($reply['files'] ?? null) ? $reply['files'] : [];

        if ((blank($content) && $files === []) || ! Cache::add($this->postedKey($messageId), true, now()->addDays(self::POSTED_TTL_DAYS))) {
            return;
        }

        try {
            $mentions = $this->groupMembers->mentionedIn($conversation, $content);

            $this->attachments->withUploads($files, fn (array $uploads) => (new MessageBuilder($assistant, $conversation, [
                'content' => $content,
                'attachments' => $uploads,
                ...($mentions !== [] ? ['content_attributes' => ['mentions' => $mentions]] : []),
            ]))->perform());
        } catch (Throwable $error) {
            Cache::forget($this->postedKey($messageId));

            throw $error;
        }

        if ($permission !== null && filled($permission['requestId'] ?? null)) {
            $this->pendingPermissions->remember($key, (string) $permission['requestId']);
        }

        Log::info('[YonaAgent] reply posted', ['conversation' => $key, 'message' => $messageId, 'permission' => $permission !== null]);
    }

    /**
     * Agent đang làm (sửa dần bong bóng "Working…") → trợ lý "đang nhập…" trong hội thoại, đi
     * đúng đường dashboard báo gõ nên kênh của hội thoại tự chuyển cho người bên kia. Agent
     * sửa bong bóng mỗi giây, nên chỉ báo lại sau mỗi nhịp.
     */
    private function showWorking(string $key): void
    {
        if (! Cache::add("yona-agent:typing:{$key}", true, self::TYPING_REFRESH_SECONDS)) {
            return;
        }

        $conversation = ConversationKey::resolve($key);
        $assistant = $conversation?->account->owner();

        if ($conversation === null || $assistant === null) {
            return;
        }

        $typing = new TypingStatusManager($conversation, $assistant, ['typing_status' => 'on']);
        $typing->toggleTypingStatus();
        $typing->relayToChannel();
    }

    private function postedKey(string $messageId): string
    {
        return "yona-agent:posted:{$messageId}";
    }
}
