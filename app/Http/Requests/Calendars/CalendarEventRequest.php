<?php

namespace App\Http\Requests\Calendars;

use App\Models\Calendar;
use App\Models\CalendarEvent;
use App\Services\Calendars\CalendarEventWriter;
use App\Services\Calendars\EventDraft;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

// Bản soạn sự kiện gửi từ hộp Sự kiện trên trang Lịch.
class CalendarEventRequest extends FormRequest
{
    private const MAX_ATTENDEES = 100;

    private const MAX_REMINDER_MINUTES = 4 * 7 * 24 * 60;

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'calendar_id' => ['required', 'integer'],
            'title' => ['present', 'nullable', 'string', 'max:1024'],
            'description' => ['nullable', 'string', 'max:8000'],
            'location' => ['nullable', 'string', 'max:255'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['required', 'date', 'after_or_equal:starts_at'],
            'all_day' => ['required', 'boolean'],
            'color' => ['nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'attendees' => ['array', 'max:'.self::MAX_ATTENDEES],
            'attendees.*' => ['email:filter'],
            'reminders.use_default' => ['required', 'boolean'],
            'reminders.minutes' => ['array', 'max:5'],
            'reminders.minutes.*' => ['integer', 'min:0', 'max:'.self::MAX_REMINDER_MINUTES],
            'recurrence' => ['nullable', 'array', 'max:5'],
            'recurrence.*' => ['string', 'max:500', 'regex:/^(RRULE|EXDATE|RDATE):/i'],
            'with_meeting' => ['nullable', 'boolean'],
            'notify_guests' => ['boolean'],
            'scope' => [Rule::in(CalendarEventWriter::SCOPES)],
        ];
    }

    public function draft(Calendar $calendar, ?CalendarEvent $current = null): EventDraft
    {
        $timezone = $calendar->timezone ?? (string) config('app.timezone');

        return new EventDraft(
            title: trim((string) $this->input('title')),
            description: $this->filled('description') ? (string) $this->input('description') : null,
            location: $this->filled('location') ? trim((string) $this->input('location')) : null,
            startsAt: CarbonImmutable::parse($this->input('starts_at')),
            endsAt: CarbonImmutable::parse($this->input('ends_at')),
            allDay: $this->boolean('all_day'),
            timezone: $timezone,
            color: $this->input('color'),
            attendees: EventDraft::attendeesFrom(array_map('strval', $this->input('attendees', [])), $current->attendees ?? []),
            reminders: [
                'use_default' => $this->boolean('reminders.use_default'),
                'minutes' => array_map('intval', $this->input('reminders.minutes', [])),
            ],
            recurrence: $this->has('recurrence') ? array_values((array) $this->input('recurrence')) : null,
            withMeeting: $this->has('with_meeting') ? $this->boolean('with_meeting') : null,
        );
    }

    public function scope(): string
    {
        return (string) $this->input('scope', CalendarEventWriter::SCOPE_THIS);
    }

    public function notifiesGuests(): bool
    {
        return $this->boolean('notify_guests');
    }
}
