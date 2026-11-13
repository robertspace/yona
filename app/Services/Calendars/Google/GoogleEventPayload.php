<?php

namespace App\Services\Calendars\Google;

use App\Services\Calendars\EventDraft;
use Carbon\CarbonImmutable;
use Illuminate\Support\Str;

/** Dịch EventDraft trung tính sang thân Event của Google Calendar API. */
final class GoogleEventPayload
{
    /**
     * @param  bool  $hasMeeting  sự kiện đang có phòng họp chưa (để không xin phòng mới hai lần)
     * @return array<string, mixed>
     */
    public function from(EventDraft $draft, bool $hasMeeting = false): array
    {
        $payload = [
            'summary' => $draft->title,
            'description' => $draft->description,
            'location' => $draft->location,
            'start' => $this->moment($draft, $draft->startsAt),
            'end' => $this->moment($draft, $draft->endsAt),
            // Không màu riêng thì sự kiện theo màu lịch.
            'colorId' => array_search($draft->color, GoogleEventMapper::EVENT_COLORS, true) ?: null,
            'attendees' => array_map(fn (array $attendee) => array_filter([
                'email' => $attendee['email'],
                'responseStatus' => $attendee['response'] ?? null,
            ]), $draft->attendees),
            'reminders' => $draft->reminders['use_default']
                ? ['useDefault' => true]
                : ['useDefault' => false, 'overrides' => array_map(fn (int $minutes) => ['method' => 'popup', 'minutes' => $minutes], $draft->reminders['minutes'])],
        ];

        if ($draft->recurrence !== null) {
            $payload['recurrence'] = $draft->recurrence;
        }

        if ($draft->withMeeting === true && ! $hasMeeting) {
            $payload['conferenceData'] = ['createRequest' => ['requestId' => (string) Str::uuid(), 'conferenceSolutionKey' => ['type' => 'hangoutsMeet']]];
        } elseif ($draft->withMeeting === false) {
            $payload['conferenceData'] = null;
        }

        return $payload;
    }

    /** @return array<string, string> */
    private function moment(EventDraft $draft, CarbonImmutable $at): array
    {
        $local = $at->setTimezone($draft->timezone);

        return $draft->allDay
            ? ['date' => $local->format('Y-m-d')]
            : ['dateTime' => $local->toRfc3339String(), 'timeZone' => $draft->timezone];
    }
}
