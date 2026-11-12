<?php

namespace App\Models;

use App\Models\Concerns\ReferencesPartitionedMessage;
use Database\Factories\NoteFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Một dòng trong sổ tay của người dùng: tự viết, hoặc lưu từ một tin (giữ đường về tin gốc).
 * Có hẹn thì lên lịch; ghim thì hiện ở đầu hội thoại chứa tin.
 */
class Note extends Model
{
    /** @use HasFactory<NoteFactory> */
    use HasFactory;

    use ReferencesPartitionedMessage;

    protected $fillable = [
        'account_id', 'contact_id', 'user_id', 'content',
        'conversation_id', 'message_id', 'message_created_at',
        'starts_at', 'due_at', 'all_day', 'completed_at', 'pinned_at', 'reminded_at',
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

    public function scopeLatestFirst(Builder $query): Builder
    {
        return $query->orderByDesc('created_at');
    }
}
