<?php

namespace App\Models;

use App\Models\Contracts\CalendarReminderSubject;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Bản sao cục bộ một sự kiện (hoặc một lần lặp) của lịch đã nối. */
class CalendarEvent extends Model implements CalendarReminderSubject
{
    protected $fillable = [
        'calendar_id', 'external_id', 'recurring_event_id', 'recurrence', 'etag', 'title',
        'description', 'location', 'starts_at', 'ends_at', 'all_day', 'timezone', 'status',
        'color', 'conference_url', 'organizer_email', 'attendees', 'self_response', 'reminders',
        'busy', 'reminded_at', 'external_updated_at', 'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'recurrence' => 'array',
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'all_day' => 'boolean',
            'attendees' => 'array',
            'reminders' => 'array',
            'busy' => 'boolean',
            'reminded_at' => 'datetime',
            'external_updated_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function calendar(): BelongsTo
    {
        return $this->belongsTo(Calendar::class);
    }

    /** Chủ lịch là người tổ chức (hoặc sự kiện không có người tổ chức riêng): được sửa nội dung. */
    public function isOrganizedByOwner(): bool
    {
        if ($this->organizer_email === null) {
            return true;
        }

        $owners = [$this->calendar->external_id, $this->calendar->calendarAccount->email];

        return in_array(mb_strtolower($this->organizer_email), array_map('mb_strtolower', $owners), true);
    }

    public function editable(): bool
    {
        return $this->calendar->writable() && $this->isOrganizedByOwner();
    }

    /** Chủ lịch là khách được mời (không phải người tổ chức): trả lời được lời mời. */
    public function canRespond(): bool
    {
        return ! $this->isOrganizedByOwner() && collect($this->attendees)->contains('self', true);
    }

    public function reminderText(): string
    {
        return $this->title !== '' ? $this->title : (string) __('calendars.UNTITLED');
    }

    // Mở trang Lịch ở kiểu Ngày, đúng ngày của sự kiện theo múi giờ của lịch.
    public function reminderUrl(): string
    {
        $day = $this->starts_at->copy()->setTimezone($this->timezone ?? $this->calendar->timezone ?? config('app.timezone'));

        return route('notebook', ['account' => $this->calendar->calendarAccount->account_id, 'view' => 'day', 'date' => $day->format('Y-m-d')]);
    }

    // Cùng khuôn với ghi chú để thẻ thông báo dùng chung; sự kiện không có tin gốc.
    public function reminderPayload(): array
    {
        return [
            'id' => $this->id,
            'content' => $this->reminderText(),
            'starts_at' => $this->starts_at->toIso8601String(),
            'due_at' => $this->ends_at->toIso8601String(),
            'all_day' => $this->all_day,
            'conversation_id' => null,
            'message_id' => null,
        ];
    }
}
