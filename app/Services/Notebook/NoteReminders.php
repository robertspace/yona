<?php

namespace App\Services\Notebook;

use App\Models\Note;
use App\Models\Notification;
use Illuminate\Database\Eloquent\Builder;

/**
 * Ghi chú tới giờ (lúc bắt đầu nếu có khoảng thời gian, không thì lúc tới hạn) thì báo người lưu: một thông báo trong chuông và đẩy về máy (người dùng tự
 * hẹn nên luôn đẩy, trừ khi đang tạm dừng thông báo). Mỗi giờ hẹn chỉ nhắc một lần.
 */
final class NoteReminders
{
    public const NOTIFICATION_TYPE = 'note_due';

    // Việc cả ngày lưu mốc đầu ngày theo giờ máy người lưu; nhắc vào buổi sáng của ngày đó.
    public const ALL_DAY_REMIND_AFTER_HOURS = 8;

    // Việc có khoảng thời gian nhắc lúc bắt đầu, việc một mốc nhắc lúc tới hạn.
    private const REMIND_FROM = 'COALESCE(starts_at, due_at)';

    // Máy chủ ngừng lâu hơn mức này thì bỏ qua lời nhắc đã quá cũ thay vì báo dồn một loạt.
    public const STALE_AFTER_HOURS = 24;

    /** @return Builder<Note> */
    public function due(): Builder
    {
        $now = now();
        $allDayCutoff = $now->copy()->subHours(self::ALL_DAY_REMIND_AFTER_HOURS);

        return Note::query()
            ->whereNotNull('user_id')
            ->whereNull('reminded_at')
            ->whereNull('completed_at')
            ->whereNotNull('due_at')
            ->whereRaw(self::REMIND_FROM.' >= ?', [$now->copy()->subHours(self::STALE_AFTER_HOURS + self::ALL_DAY_REMIND_AFTER_HOURS)])
            ->where(fn (Builder $query) => $query
                ->where(fn (Builder $timed) => $timed->where('all_day', false)->whereRaw(self::REMIND_FROM.' <= ?', [$now]))
                ->orWhere(fn (Builder $allDay) => $allDay->where('all_day', true)->whereRaw(self::REMIND_FROM.' <= ?', [$allDayCutoff])));
    }

    public function remind(Note $note): void
    {
        $note->forceFill(['reminded_at' => now()])->saveQuietly();

        $note->user?->notifications()->create([
            'notification_type' => Notification::typeValue(self::NOTIFICATION_TYPE),
            'account_id' => $note->account_id,
            'primary_actor_type' => $note->getMorphClass(),
            'primary_actor_id' => $note->id,
        ]);
    }

    // Ghi chú bị xoá thì thông báo về nó cũng không còn chỗ để mở.
    public function forget(Note $note): void
    {
        Notification::query()
            ->where('primary_actor_type', $note->getMorphClass())
            ->where('primary_actor_id', $note->id)
            ->get()
            ->each->delete();
    }
}
