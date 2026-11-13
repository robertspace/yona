<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Bản sao cục bộ một sự kiện (hoặc một lần lặp) của lịch đã nối. */
class CalendarEvent extends Model
{
    protected $fillable = [
        'calendar_id', 'external_id', 'recurring_event_id', 'recurrence', 'etag', 'title',
        'description', 'location', 'starts_at', 'ends_at', 'all_day', 'timezone', 'status',
        'color', 'conference_url', 'organizer_email', 'attendees', 'self_response', 'reminders',
        'busy', 'reminded_at', 'external_updated_at',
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
        ];
    }

    public function calendar(): BelongsTo
    {
        return $this->belongsTo(Calendar::class);
    }
}
