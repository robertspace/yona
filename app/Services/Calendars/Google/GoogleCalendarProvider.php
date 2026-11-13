<?php

namespace App\Services\Calendars\Google;

use App\Models\Calendar;
use App\Models\CalendarAccount;
use App\Services\Calendars\CalendarChanges;
use App\Services\Calendars\CalendarEventConflict;
use App\Services\Calendars\CalendarNotification;
use App\Services\Calendars\CalendarProvider;
use App\Services\Calendars\CalendarProviderException;
use App\Services\Calendars\CalendarWatch;
use App\Services\Calendars\EventDraft;
use App\Services\Calendars\RemoteCalendar;
use App\Services\Calendars\RemoteCalendarAccount;
use App\Services\Calendars\RemoteEvent;
use App\Services\OAuth\AuthorizationCode\OAuthTokenException;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

final class GoogleCalendarProvider implements CalendarProvider
{
    private const REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';

    private const CALENDAR_LIST_PAGE_SIZE = 250;

    private const EVENTS_PAGE_SIZE = 2500;

    // Google giữ kênh tối đa vài tuần; xin một tuần, CalendarWatches tự mở kênh mới trước khi hết hạn.
    private const WATCH_TTL_SECONDS = 7 * 24 * 3600;

    private const ACCESS_ROLES = [
        'owner' => Calendar::ROLE_OWNER,
        'writer' => Calendar::ROLE_WRITER,
        'reader' => Calendar::ROLE_READER,
        'freeBusyReader' => Calendar::ROLE_FREE_BUSY,
    ];

    public function __construct(
        private readonly GoogleCalendarOAuthClient $oauth,
        private readonly GoogleCalendarApi $api,
        private readonly GoogleEventMapper $mapper,
        private readonly GoogleEventPayload $payload,
    ) {}

    public function key(): string
    {
        return 'google';
    }

    public function available(): bool
    {
        return $this->oauth->enabled();
    }

    public function eventColors(): array
    {
        return array_values(GoogleEventMapper::EVENT_COLORS);
    }

    public function authorizationUrl(string $state, string $redirectUri): string
    {
        return $this->oauth->authorizationUrl($state, $redirectUri);
    }

    public function connect(string $code, string $redirectUri): RemoteCalendarAccount
    {
        try {
            $tokens = $this->oauth->exchangeCode($code, $redirectUri);
        } catch (OAuthTokenException $exception) {
            throw new CalendarProviderException($exception->getMessage(), $exception->revoked, $exception);
        }

        if ($tokens->subject === null || $tokens->email === null || $tokens->refreshToken === null) {
            throw new CalendarProviderException('google did not return identity or refresh token');
        }

        // Màn đồng ý của Google cho bỏ tick từng quyền: thiếu quyền lịch thì không nối nửa vời.
        if (! $tokens->granted(GoogleCalendarOAuthClient::CALENDAR_LIST_SCOPE) || ! $tokens->granted(GoogleCalendarOAuthClient::EVENTS_SCOPE)) {
            throw new CalendarProviderException('calendar scopes not granted', revoked: true);
        }

        return new RemoteCalendarAccount(
            externalId: $tokens->subject,
            email: $tokens->email,
            displayName: $tokens->name,
            credentials: GoogleCalendarApi::credentialsFrom($tokens),
        );
    }

    public function calendars(CalendarAccount $calendarAccount): array
    {
        $calendars = [];
        $pageToken = null;

        do {
            $page = $this->api->get($calendarAccount, '/users/me/calendarList', array_filter([
                'maxResults' => self::CALENDAR_LIST_PAGE_SIZE,
                'pageToken' => $pageToken,
            ]));

            foreach ($page['items'] ?? [] as $item) {
                $calendars[] = new RemoteCalendar(
                    externalId: (string) $item['id'],
                    name: (string) ($item['summaryOverride'] ?? $item['summary'] ?? $item['id']),
                    timezone: $item['timeZone'] ?? null,
                    color: $item['backgroundColor'] ?? null,
                    accessRole: self::ACCESS_ROLES[$item['accessRole'] ?? ''] ?? Calendar::ROLE_FREE_BUSY,
                    isPrimary: (bool) ($item['primary'] ?? false),
                    shownByDefault: (bool) ($item['selected'] ?? false),
                );
            }

            $pageToken = $page['nextPageToken'] ?? null;
        } while ($pageToken !== null);

        return $calendars;
    }

    public function disconnect(CalendarAccount $calendarAccount): void
    {
        $token = $calendarAccount->credentials['refresh_token'] ?? null;

        if (! is_string($token) || $token === '') {
            return;
        }

        try {
            Http::asForm()->timeout(10)->post(self::REVOKE_ENDPOINT, ['token' => $token]);
        } catch (ConnectionException) {
            // Không thu hồi được thì token vẫn bị bỏ ở Yona; người dùng gỡ thêm ở tài khoản Google nếu muốn.
        }
    }

    public function changes(CalendarAccount $calendarAccount, Calendar $calendar, ?string $syncToken, CarbonInterface $since): CalendarChanges
    {
        $events = [];
        $removedIds = [];
        $pageToken = null;
        $path = $this->eventsPath($calendar);
        // Mỗi lần lặp của sự kiện lặp là một sự kiện riêng; mốc đồng bộ không đi cùng timeMin.
        $query = ['singleEvents' => 'true', 'maxResults' => self::EVENTS_PAGE_SIZE];
        $query += $syncToken !== null ? ['syncToken' => $syncToken] : ['timeMin' => $since->toRfc3339String()];
        // Sự kiện "nhắc theo mặc định của lịch" mang luôn số phút mặc định để Yona tự nhắc được.
        $defaultReminders = $this->defaultReminderMinutes($calendarAccount, $calendar);

        do {
            $page = $this->api->get($calendarAccount, $path, array_filter([...$query, 'pageToken' => $pageToken]));

            foreach ($page['items'] ?? [] as $item) {
                if ($this->mapper->isRemoved($item)) {
                    $removedIds[] = (string) $item['id'];
                } else {
                    $events[] = $this->mapper->toRemoteEvent($item, $calendar, $defaultReminders);
                }
            }

            $pageToken = $page['nextPageToken'] ?? null;
        } while ($pageToken !== null);

        return new CalendarChanges($events, $removedIds, (string) ($page['nextSyncToken'] ?? ''), complete: $syncToken === null);
    }

    public function watch(CalendarAccount $calendarAccount, Calendar $calendar, string $channelId, string $token, string $address): CalendarWatch
    {
        $channel = $this->api->post($calendarAccount, $this->eventsPath($calendar).'/watch', [
            'id' => $channelId,
            'type' => 'web_hook',
            'address' => $address,
            'token' => $token,
            'params' => ['ttl' => (string) self::WATCH_TTL_SECONDS],
        ]);

        return new CalendarWatch(
            channelId: $channelId,
            resourceId: (string) ($channel['resourceId'] ?? ''),
            expiresAt: CarbonImmutable::createFromTimestampMs((int) ($channel['expiration'] ?? now()->addSeconds(self::WATCH_TTL_SECONDS)->getTimestampMs())),
        );
    }

    public function stopWatch(CalendarAccount $calendarAccount, Calendar $calendar): void
    {
        if ($calendar->watch_channel_id === null || $calendar->watch_resource_id === null) {
            return;
        }

        try {
            $this->api->post($calendarAccount, '/channels/stop', ['id' => $calendar->watch_channel_id, 'resourceId' => $calendar->watch_resource_id]);
        } catch (CalendarProviderException) {
            // Kênh đã hết hạn hoặc tài khoản mất quyền: Google tự đóng kênh, không còn gì để làm.
        }
    }

    public function notification(Request $request): ?CalendarNotification
    {
        $channelId = (string) $request->header('X-Goog-Channel-ID');
        $state = (string) $request->header('X-Goog-Resource-State');

        if ($channelId === '' || $state === '') {
            return null;
        }

        return new CalendarNotification($channelId, (string) $request->header('X-Goog-Channel-Token'), handshake: $state === 'sync');
    }

    public function event(CalendarAccount $calendarAccount, Calendar $calendar, string $externalId): RemoteEvent
    {
        return $this->mapper->toRemoteEvent($this->api->get($calendarAccount, $this->eventPath($calendar, $externalId)), $calendar);
    }

    public function createEvent(CalendarAccount $calendarAccount, Calendar $calendar, EventDraft $draft, bool $notifyGuests): RemoteEvent
    {
        $created = $this->api->post($calendarAccount, $this->eventsPath($calendar), $this->payload->from($draft), $this->writeQuery($notifyGuests));

        return $this->mapper->toRemoteEvent($created, $calendar);
    }

    public function updateEvent(CalendarAccount $calendarAccount, Calendar $calendar, string $externalId, EventDraft $draft, bool $notifyGuests, ?CarbonInterface $unchangedSince): RemoteEvent
    {
        $current = $this->api->get($calendarAccount, $this->eventPath($calendar, $externalId));

        // Etag của từng lần lặp trong danh sách khác etag khi ghi nên không dùng If-Match được; so mốc `updated`.
        if ($unchangedSince !== null && isset($current['updated']) && CarbonImmutable::parse($current['updated'])->gt($unchangedSince)) {
            throw new CalendarEventConflict('google calendar event changed since last read');
        }

        $updated = $this->api->patch(
            $calendarAccount,
            $this->eventPath($calendar, $externalId),
            $this->payload->from($draft, hasMeeting: isset($current['conferenceData']) || isset($current['hangoutLink'])),
            $this->writeQuery($notifyGuests),
        );

        return $this->mapper->toRemoteEvent($updated, $calendar);
    }

    public function deleteEvent(CalendarAccount $calendarAccount, Calendar $calendar, string $externalId, bool $notifyGuests): void
    {
        $this->api->delete($calendarAccount, $this->eventPath($calendar, $externalId), ['sendUpdates' => $notifyGuests ? 'all' : 'none']);
    }

    public function moveEvent(CalendarAccount $calendarAccount, Calendar $from, Calendar $to, string $externalId): RemoteEvent
    {
        $moved = $this->api->post($calendarAccount, $this->eventPath($from, $externalId).'/move', [], ['destination' => $to->external_id]);

        return $this->mapper->toRemoteEvent($moved, $to);
    }

    // Google chỉ nhận trả lời qua danh sách khách: đổi đúng dòng của mình, giữ nguyên người khác.
    public function respond(CalendarAccount $calendarAccount, Calendar $calendar, string $externalId, string $response): RemoteEvent
    {
        $current = $this->api->get($calendarAccount, $this->eventPath($calendar, $externalId));
        $attendees = array_map(
            fn (array $attendee) => ($attendee['self'] ?? false) ? [...$attendee, 'responseStatus' => $response] : $attendee,
            $current['attendees'] ?? [],
        );
        $updated = $this->api->patch($calendarAccount, $this->eventPath($calendar, $externalId), ['attendees' => $attendees], ['sendUpdates' => 'all']);

        return $this->mapper->toRemoteEvent($updated, $calendar);
    }

    /** @return list<int> */
    private function defaultReminderMinutes(CalendarAccount $calendarAccount, Calendar $calendar): array
    {
        $entry = $this->api->get($calendarAccount, '/users/me/calendarList/'.rawurlencode($calendar->external_id));

        return array_values(array_map(fn (array $reminder) => (int) $reminder['minutes'], $entry['defaultReminders'] ?? []));
    }

    private function eventsPath(Calendar $calendar): string
    {
        return '/calendars/'.rawurlencode($calendar->external_id).'/events';
    }

    private function eventPath(Calendar $calendar, string $externalId): string
    {
        return $this->eventsPath($calendar).'/'.rawurlencode($externalId);
    }

    /** @return array<string, string|int> */
    private function writeQuery(bool $notifyGuests): array
    {
        return ['sendUpdates' => $notifyGuests ? 'all' : 'none', 'conferenceDataVersion' => 1];
    }
}
