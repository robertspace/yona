<?php

namespace App\Services\Calendars\Google;

use App\Models\Calendar;
use App\Models\CalendarAccount;
use App\Services\Calendars\CalendarProvider;
use App\Services\Calendars\CalendarProviderException;
use App\Services\Calendars\RemoteCalendar;
use App\Services\Calendars\RemoteCalendarAccount;
use App\Services\OAuth\AuthorizationCode\OAuthTokenException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

final class GoogleCalendarProvider implements CalendarProvider
{
    private const REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';

    private const CALENDAR_LIST_PAGE_SIZE = 250;

    private const ACCESS_ROLES = [
        'owner' => Calendar::ROLE_OWNER,
        'writer' => Calendar::ROLE_WRITER,
        'reader' => Calendar::ROLE_READER,
        'freeBusyReader' => Calendar::ROLE_FREE_BUSY,
    ];

    public function __construct(
        private readonly GoogleCalendarOAuthClient $oauth,
        private readonly GoogleCalendarApi $api,
    ) {}

    public function key(): string
    {
        return 'google';
    }

    public function available(): bool
    {
        return $this->oauth->enabled();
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
}
