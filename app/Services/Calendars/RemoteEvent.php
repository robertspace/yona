<?php

namespace App\Services\Calendars;

use Carbon\CarbonImmutable;

/** Một sự kiện (hoặc một lần lặp) đọc từ nhà cung cấp, đã quy về dạng trung tính. */
final class RemoteEvent
{
    public const STATUS_CONFIRMED = 'confirmed';

    public const STATUS_TENTATIVE = 'tentative';

    /**
     * @param  list<string>|null  $recurrence  quy tắc lặp (RRULE...) của sự kiện gốc
     * @param  list<array{email: string, name: ?string, response: string, organizer: bool, self: bool, optional: bool}>  $attendees
     * @param  array{use_default: bool, minutes: list<int>}  $reminders
     */
    public function __construct(
        public readonly string $externalId,
        public readonly ?string $recurringEventId,
        public readonly ?array $recurrence,
        public readonly string $etag,
        public readonly string $title,
        public readonly ?string $description,
        public readonly ?string $location,
        public readonly CarbonImmutable $startsAt,
        public readonly CarbonImmutable $endsAt,
        public readonly bool $allDay,
        public readonly ?string $timezone,
        public readonly string $status,
        public readonly ?string $color,
        public readonly ?string $conferenceUrl,
        public readonly ?string $organizerEmail,
        public readonly array $attendees,
        public readonly ?string $selfResponse,
        public readonly array $reminders,
        public readonly bool $busy,
        public readonly ?CarbonImmutable $updatedAt,
    ) {}

    /**
     * Cột của calendar_events. Mốc giờ quy về múi giờ ứng dụng vì cột timestamp không lưu múi giờ.
     *
     * @return array<string, mixed>
     */
    public function attributes(): array
    {
        $appTimezone = (string) config('app.timezone');

        return [
            'external_id' => $this->externalId,
            'recurring_event_id' => $this->recurringEventId,
            'recurrence' => $this->recurrence,
            'etag' => $this->etag,
            'title' => $this->title,
            'description' => $this->description,
            'location' => $this->location,
            'starts_at' => $this->startsAt->setTimezone($appTimezone),
            'ends_at' => $this->endsAt->setTimezone($appTimezone),
            'all_day' => $this->allDay,
            'timezone' => $this->timezone,
            'status' => $this->status,
            'color' => $this->color,
            'conference_url' => $this->conferenceUrl,
            'organizer_email' => $this->organizerEmail,
            'attendees' => $this->attendees,
            'self_response' => $this->selfResponse,
            'reminders' => $this->reminders,
            'busy' => $this->busy,
            'external_updated_at' => $this->updatedAt?->setTimezone($appTimezone),
        ];
    }
}
