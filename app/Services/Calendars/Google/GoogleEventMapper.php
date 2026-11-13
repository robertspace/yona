<?php

namespace App\Services\Calendars\Google;

use App\Models\Calendar;
use App\Services\Calendars\RemoteEvent;
use Carbon\CarbonImmutable;

/** Quy một Event của Google Calendar API về RemoteEvent trung tính. */
final class GoogleEventMapper
{
    /** Bảng màu sự kiện cố định của Google (colorId 1–11). */
    public const EVENT_COLORS = [
        '1' => '#a4bdfc', '2' => '#7ae7bf', '3' => '#dbadff', '4' => '#ff887c', '5' => '#fbd75b', '6' => '#ffb878',
        '7' => '#46d6db', '8' => '#e1e1e1', '9' => '#5484ed', '10' => '#51b749', '11' => '#dc2127',
    ];

    /** Loại sự kiện chỉ là trạng thái làm việc, không phải việc trên lịch. */
    private const IGNORED_TYPES = ['workingLocation'];

    /** Sự kiện đã huỷ hoặc thuộc loại bỏ qua thì không có trên lịch Yona. */
    public function isRemoved(array $item): bool
    {
        return ($item['status'] ?? '') === 'cancelled' || in_array($item['eventType'] ?? 'default', self::IGNORED_TYPES, true);
    }

    /**
     * @param  array<string, mixed>  $item
     * @param  list<int>  $defaultReminders  số phút nhắc mặc định của lịch, dùng khi sự kiện nhắc theo mặc định
     */
    public function toRemoteEvent(array $item, Calendar $calendar, array $defaultReminders = []): RemoteEvent
    {
        $timezone = $item['start']['timeZone'] ?? $calendar->timezone ?? (string) config('app.timezone');
        $allDay = isset($item['start']['date']);
        $attendees = array_map(fn (array $attendee) => [
            'email' => (string) ($attendee['email'] ?? ''),
            'name' => $attendee['displayName'] ?? null,
            'response' => (string) ($attendee['responseStatus'] ?? 'needsAction'),
            'organizer' => (bool) ($attendee['organizer'] ?? false),
            'self' => (bool) ($attendee['self'] ?? false),
            'optional' => (bool) ($attendee['optional'] ?? false),
        ], $item['attendees'] ?? []);
        $self = collect($attendees)->firstWhere('self', true);

        return new RemoteEvent(
            externalId: (string) $item['id'],
            recurringEventId: $item['recurringEventId'] ?? null,
            recurrence: $item['recurrence'] ?? null,
            etag: (string) ($item['etag'] ?? ''),
            title: trim((string) ($item['summary'] ?? '')),
            description: filled($item['description'] ?? null) ? (string) $item['description'] : null,
            location: filled($item['location'] ?? null) ? mb_substr((string) $item['location'], 0, 255) : null,
            startsAt: $this->moment($item['start'] ?? [], $timezone),
            endsAt: $this->moment($item['end'] ?? $item['start'] ?? [], $timezone),
            allDay: $allDay,
            timezone: $timezone,
            status: ($item['status'] ?? '') === RemoteEvent::STATUS_TENTATIVE ? RemoteEvent::STATUS_TENTATIVE : RemoteEvent::STATUS_CONFIRMED,
            color: self::EVENT_COLORS[$item['colorId'] ?? ''] ?? null,
            conferenceUrl: $this->conferenceUrl($item),
            organizerEmail: $item['organizer']['email'] ?? null,
            attendees: $attendees,
            selfResponse: $self['response'] ?? null,
            reminders: ($item['reminders']['useDefault'] ?? true)
                ? ['use_default' => true, 'minutes' => $defaultReminders]
                : ['use_default' => false, 'minutes' => array_values(array_map(fn (array $override) => (int) $override['minutes'], $item['reminders']['overrides'] ?? []))],
            busy: ($item['transparency'] ?? 'opaque') !== 'transparent',
            updatedAt: isset($item['updated']) ? CarbonImmutable::parse($item['updated']) : null,
        );
    }

    /**
     * Cả ngày: Google trả `date` (ngày kết thúc không tính), quy về nửa đêm theo múi giờ của lịch.
     *
     * @param  array<string, string>  $time
     */
    private function moment(array $time, string $timezone): CarbonImmutable
    {
        return isset($time['date'])
            ? CarbonImmutable::parse($time['date'], $timezone)->startOfDay()
            : CarbonImmutable::parse($time['dateTime'] ?? 'now');
    }

    /** @param  array<string, mixed>  $item */
    private function conferenceUrl(array $item): ?string
    {
        $video = collect($item['conferenceData']['entryPoints'] ?? [])->firstWhere('entryPointType', 'video');

        $url = $video['uri'] ?? $item['hangoutLink'] ?? null;

        return is_string($url) ? mb_substr($url, 0, 255) : null;
    }
}
