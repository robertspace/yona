<?php

namespace App\Services\Notebook;

use App\Models\Account;
use App\Models\Attachment;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\Note;
use App\Models\User;
use App\Support\Database\LikePattern;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Sổ tay của một người trong hộp thư của họ: ghi chú tự viết hoặc lưu từ tin của bất kỳ kênh
 * nào. Ghi chú có hẹn lên lịch; ghi chú ghim hiện ở đầu hội thoại chứa tin gốc. Với nhóm,
 * hội thoại là dòng riêng của người lưu nên ghim và ghi chú không lộ cho thành viên khác.
 */
final class Notebook
{
    public const MAX_RANGE_DAYS = 62;

    public const MAX_UNDATED = 200;

    private const RELATIONS = ['conversation.inbox.channel', 'conversation.contact', 'message', 'attachments'];

    public function __construct(private readonly NoteReminders $reminders) {}

    /** @return Collection<int, Note> */
    public function between(Account $account, User $user, CarbonInterface $from, CarbonInterface $to): Collection
    {
        return $this->of($account, $user)
            // Ghi chú có khoảng thời gian hiện ở mọi ngày nó đi qua, không chỉ ngày kết thúc.
            ->where('due_at', '>=', $from)
            ->whereRaw('COALESCE(starts_at, due_at) < ?', [$to])
            ->orderByRaw('COALESCE(starts_at, due_at)')
            ->orderBy('id')
            ->get();
    }

    /** @return Collection<int, Note> */
    public function undated(Account $account, User $user): Collection
    {
        return $this->of($account, $user)
            ->whereNull('due_at')
            ->orderByRaw('completed_at IS NOT NULL')
            ->latest()
            ->limit(self::MAX_UNDATED)
            ->get();
    }

    /** @return Collection<int, Note> */
    public function pinnedIn(Conversation $conversation, User $user): Collection
    {
        return $this->of($conversation->account, $user)
            ->where('conversation_id', $conversation->id)
            ->whereNotNull('pinned_at')
            ->orderByDesc('pinned_at')
            ->get();
    }

    /**
     * Ghi chú có chứa chữ cần tìm, gần hôm nay nhất trước; ghi chú chưa có ngày xếp cuối.
     *
     * @return Collection<int, Note>
     */
    public function search(Account $account, User $user, string $text, int $limit): Collection
    {
        return $this->of($account, $user)
            ->where('content', 'ilike', LikePattern::contains($text))
            ->orderByRaw('due_at IS NULL')
            ->orderByRaw('ABS(EXTRACT(EPOCH FROM (COALESCE(starts_at, due_at) - ?)))', [now()])
            ->limit($limit)
            ->get();
    }

    public function find(Account $account, User $user, int $noteId): Note
    {
        return $this->of($account, $user)->findOrFail($noteId);
    }

    /** @param  array{content: string, starts_at?: ?CarbonInterface, due_at?: ?CarbonInterface, all_day?: bool, pinned?: bool}  $attributes */
    public function write(Account $account, User $user, array $attributes, ?Conversation $conversation = null, ?Message $message = null): Note
    {
        $note = new Note([
            'account_id' => $account->id,
            'user_id' => $user->id,
            'conversation_id' => $conversation?->id,
            'contact_id' => $conversation?->contact_id,
            'message_id' => $message?->id,
            'message_created_at' => $message === null ? null : Note::messageCreatedAtOf($message),
            'all_day' => false,
        ]);

        return $this->apply($note, $attributes);
    }

    /** @param  array{content?: string, starts_at?: ?CarbonInterface, due_at?: ?CarbonInterface, all_day?: bool, pinned?: bool, completed?: bool}  $attributes */
    public function revise(Note $note, array $attributes): Note
    {
        return $this->apply($note, $attributes);
    }

    public function erase(Note $note): void
    {
        $this->reminders->forget($note);
        DB::transaction(fn () => $note->delete());
    }

    /** @param  array<string, mixed>  $attributes */
    private function apply(Note $note, array $attributes): Note
    {
        $note->fill(array_intersect_key($attributes, array_flip(['content', 'starts_at', 'due_at', 'all_day', 'color'])));

        // Ghim là ghim trong một hội thoại: ghi chú tự viết không có chỗ để ghim.
        if (array_key_exists('pinned', $attributes)) {
            $note->pinned_at = $attributes['pinned'] && $note->conversation_id !== null ? ($note->pinned_at ?? now()) : null;
        }

        if (array_key_exists('completed', $attributes)) {
            $note->completed_at = $attributes['completed'] ? ($note->completed_at ?? now()) : null;
        }

        if ($note->due_at === null) {
            $note->all_day = false;
        }

        // Khoảng thời gian cần cả hai đầu và đi xuôi; không thì ghi chú chỉ là một mốc.
        if ($note->due_at === null || ($note->starts_at !== null && $note->starts_at->gte($note->due_at))) {
            $note->starts_at = null;
        }

        // Đổi giờ hẹn là một lời hẹn mới: nhắc lại theo giờ mới.
        if ($note->isDirty(['starts_at', 'due_at', 'all_day'])) {
            $note->reminded_at = null;
        }

        DB::transaction(function () use ($note, $attributes) {
            $note->save();

            if (array_key_exists('attachments', $attributes)) {
                $this->syncAttachments($note, $attributes['attachments']);
            }
        });

        return $note->load(self::RELATIONS);
    }

    /**
     * Danh sách tệp gửi lên là toàn bộ tệp của ghi chú sau khi lưu: id là tệp đã có (giữ),
     * chuỗi là tham chiếu tệp vừa tải lên đã ký kèm account (gắn mới), tệp đã có mà vắng mặt thì xoá.
     *
     * @param  list<int|string>  $references
     */
    private function syncAttachments(Note $note, array $references): void
    {
        $keptIds = array_map('intval', array_filter($references, 'is_int'));
        $note->attachments()->whereNotIn('id', $keptIds)->get()->each->delete();

        foreach (array_filter($references, 'is_string') as $signedUpload) {
            $note->attachments()->create(Attachment::resolveSignedUpload($signedUpload, $note->account_id));
        }

        $note->unsetRelation('attachments');
    }

    /** @return Builder<Note> */
    private function of(Account $account, User $user): Builder
    {
        return Note::query()
            ->where('account_id', $account->id)
            ->where('user_id', $user->id)
            ->with(self::RELATIONS);
    }
}
