<?php

namespace App\Models;

use App\Models\Concerns\ReferencesPartitionedMessage;
use App\Models\Contracts\CalendarReminderSubject;
use App\Services\Notebook\NoteLinks;
use App\Support\RealtimePayload;
use Database\Factories\NoteFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphMany;

/**
 * Một dòng trong sổ tay của người dùng: tự viết, hoặc lưu từ một tin (giữ đường về tin gốc).
 * Có hẹn thì lên lịch; ghim thì hiện ở đầu hội thoại chứa tin.
 */
class Note extends Model implements CalendarReminderSubject
{
    /** @use HasFactory<NoteFactory> */
    use HasFactory;

    use ReferencesPartitionedMessage;

    /** Màu tự chọn được, cùng bảng màu tươi của lịch; tên màu là nguồn chuẩn cho cả giao diện. */
    public const COLORS = ['blue', 'orange', 'teal', 'pink', 'green', 'amber', 'cyan', 'ruby'];

    public const MAX_ATTACHMENTS = 10;

    protected $fillable = [
        'account_id', 'contact_id', 'user_id', 'content',
        'conversation_id', 'message_id', 'message_created_at',
        'starts_at', 'due_at', 'all_day', 'completed_at', 'pinned_at', 'reminded_at', 'color',
    ];

    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'due_at' => 'datetime',
            'all_day' => 'boolean',
            'completed_at' => 'datetime',
            'pinned_at' => 'datetime',
            'reminded_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // ensure_account_id: account luôn lấy theo hội thoại hoặc liên hệ đang gắn.
        static::saving(function (Note $note) {
            $note->account_id = $note->conversation?->account_id ?? $note->contact?->account_id ?? $note->account_id;
        });

        // Xoá ghi chú từ bất kỳ đâu (sổ tay, tab ghi chú của hồ sơ) đều xoá tệp đính kèm và tệp đã lưu của nó.
        static::deleting(fn (Note $note) => $note->attachments()->get()->each->delete());
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(Account::class);
    }

    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    public function message(): BelongsTo
    {
        return $this->belongsTo(Message::class);
    }

    /** Tệp đính kèm của ghi chú, dùng chung bảng attachments với tin nhắn và macro. */
    public function attachments(): MorphMany
    {
        return $this->morphMany(Attachment::class, 'attachable');
    }

    public function scopeLatestFirst(Builder $query): Builder
    {
        return $query->orderByDesc('created_at');
    }

    public function reminderText(): string
    {
        return $this->content;
    }

    public function reminderUrl(): string
    {
        return app(NoteLinks::class)->openUrl($this);
    }

    public function reminderPayload(): array
    {
        return RealtimePayload::notificationNoteActor($this);
    }
}
