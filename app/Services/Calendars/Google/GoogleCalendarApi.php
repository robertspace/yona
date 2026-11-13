<?php

namespace App\Services\Calendars\Google;

use App\Models\CalendarAccount;
use App\Services\Calendars\CalendarProviderException;
use App\Services\Calendars\CalendarSyncTokenExpired;
use App\Services\OAuth\AuthorizationCode\OAuthTokenException;
use App\Services\OAuth\AuthorizationCode\OAuthTokens;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * Gọi Google Calendar API thay mặt một tài khoản đã nối: giữ access token còn hạn
 * (làm mới bằng refresh token và lưu lại), đổi lỗi HTTP thành CalendarProviderException.
 */
final class GoogleCalendarApi
{
    private const BASE_URL = 'https://www.googleapis.com/calendar/v3';

    private const REFRESH_MARGIN_SECONDS = 300;

    public function __construct(private readonly GoogleCalendarOAuthClient $oauth) {}

    /** @return array<string, mixed> credentials lưu ở calendar_accounts */
    public static function credentialsFrom(OAuthTokens $tokens, ?string $previousRefreshToken = null): array
    {
        return [
            'access_token' => $tokens->accessToken,
            // Google không trả refresh token mới khi làm mới: giữ cái cũ.
            'refresh_token' => $tokens->refreshToken ?? $previousRefreshToken,
            'expires_at' => $tokens->expiresAt->toIso8601String(),
        ];
    }

    /**
     * @param  array<string, mixed>  $query
     * @return array<string, mixed>
     *
     * @throws CalendarProviderException
     */
    public function get(CalendarAccount $calendarAccount, string $path, array $query = []): array
    {
        return $this->send($calendarAccount, 'GET', $path, $query);
    }

    /**
     * @param  array<string, mixed>  $body
     * @param  array<string, mixed>  $query
     * @return array<string, mixed>
     *
     * @throws CalendarProviderException
     */
    public function post(CalendarAccount $calendarAccount, string $path, array $body = [], array $query = []): array
    {
        return $this->send($calendarAccount, 'POST', $path, $query, $body);
    }

    /**
     * @param  array<string, mixed>  $body
     * @param  array<string, mixed>  $query
     * @return array<string, mixed>
     *
     * @throws CalendarProviderException
     */
    public function patch(CalendarAccount $calendarAccount, string $path, array $body, array $query = []): array
    {
        return $this->send($calendarAccount, 'PATCH', $path, $query, $body);
    }

    /**
     * @param  array<string, mixed>  $query
     *
     * @throws CalendarProviderException
     */
    public function delete(CalendarAccount $calendarAccount, string $path, array $query = []): void
    {
        $this->send($calendarAccount, 'DELETE', $path, $query);
    }

    /**
     * @param  array<string, mixed>  $query
     * @param  array<string, mixed>|null  $body
     * @return array<string, mixed>
     *
     * @throws CalendarProviderException
     */
    private function send(CalendarAccount $calendarAccount, string $method, string $path, array $query, ?array $body = null): array
    {
        $options = ['query' => $query];

        if ($body !== null) {
            $options['json'] = (object) $body;
        }

        try {
            $response = Http::withToken($this->accessToken($calendarAccount))
                ->acceptJson()
                ->timeout(20)
                ->send($method, self::BASE_URL.$path, $options);
        } catch (ConnectionException $exception) {
            throw new CalendarProviderException("google calendar unreachable: {$exception->getMessage()}", false, $exception);
        }

        return $this->decode($response);
    }

    /** @throws CalendarProviderException */
    private function accessToken(CalendarAccount $calendarAccount): string
    {
        $credentials = $calendarAccount->credentials ?? [];
        $accessToken = (string) ($credentials['access_token'] ?? '');
        $expiresAt = isset($credentials['expires_at']) ? CarbonImmutable::parse($credentials['expires_at']) : null;

        if ($accessToken !== '' && $expiresAt?->subSeconds(self::REFRESH_MARGIN_SECONDS)->isFuture()) {
            return $accessToken;
        }

        $refreshToken = (string) ($credentials['refresh_token'] ?? '');

        if ($refreshToken === '') {
            throw new CalendarProviderException('missing refresh token', revoked: true);
        }

        try {
            $tokens = $this->oauth->refreshTokens($refreshToken);
        } catch (OAuthTokenException $exception) {
            throw new CalendarProviderException($exception->getMessage(), $exception->revoked, $exception);
        }

        $calendarAccount->forceFill(['credentials' => self::credentialsFrom($tokens, $refreshToken)])->save();

        return $tokens->accessToken;
    }

    /**
     * 401: token hỏng; 403 thiếu quyền (người dùng bỏ tick quyền lịch khi đồng ý) — cả hai phải kết nối lại.
     *
     * @return array<string, mixed>
     *
     * @throws CalendarProviderException
     */
    private function decode(Response $response): array
    {
        if ($response->successful()) {
            return (array) $response->json();
        }

        $reason = (string) $response->json('error.errors.0.reason', $response->json('error.status', 'unknown'));

        // 410 cũng là "sự kiện đã bị xoá" khi ghi; chỉ hai lý do này mới là mốc đồng bộ hết hạn.
        if ($response->status() === 410 && in_array($reason, ['fullSyncRequired', 'updatedMinTooLongAgo'], true)) {
            throw new CalendarSyncTokenExpired('google calendar sync token expired');
        }

        $revoked = $response->status() === 401
            || ($response->status() === 403 && in_array($reason, ['insufficientPermissions', 'forbidden', 'PERMISSION_DENIED'], true));

        throw new CalendarProviderException("google calendar {$response->status()}: {$reason}", $revoked);
    }
}
