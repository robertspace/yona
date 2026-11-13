<?php

namespace App\Services\Calendars\Google;

use App\Services\OAuth\AuthorizationCode\AuthorizationCodeClient;
use App\Services\OAuth\AuthorizationCode\GoogleAuthorizationEndpoints;

/** Ứng dụng OAuth của Google cho Lịch: đọc danh sách lịch, đọc và ghi sự kiện. */
final class GoogleCalendarOAuthClient extends AuthorizationCodeClient
{
    use GoogleAuthorizationEndpoints {
        extraAuthorizeParameters as private googleAuthorizeParameters;
    }

    public const CALENDAR_LIST_SCOPE = 'https://www.googleapis.com/auth/calendar.calendarlist.readonly';

    public const EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

    public function enabled(): bool
    {
        return $this->hasCredentials();
    }

    public function scope(): string
    {
        return implode(' ', ['openid', 'email', 'profile', self::CALENDAR_LIST_SCOPE, self::EVENTS_SCOPE]);
    }

    // Cùng OAuth client với đăng nhập Google; redirect URI của Lịch khai thêm trên client đó.
    protected function configKey(): string
    {
        return 'google';
    }

    // Một người nối được nhiều tài khoản Google: luôn cho chọn tài khoản.
    protected function extraAuthorizeParameters(): array
    {
        return [...$this->googleAuthorizeParameters(), 'prompt' => 'select_account consent'];
    }
}
