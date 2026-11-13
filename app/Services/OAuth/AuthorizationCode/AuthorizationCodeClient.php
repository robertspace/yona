<?php

namespace App\Services\OAuth\AuthorizationCode;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Ứng dụng OAuth theo luồng authorization code + refresh token: mỗi nhà cung cấp khai
 * endpoint, scope và khoá cấu hình; phần dựng URL ủy quyền và trao đổi token dùng chung.
 */
abstract class AuthorizationCodeClient
{
    abstract protected function authorizeEndpoint(): string;

    abstract protected function tokenEndpoint(): string;

    abstract public function scope(): string;

    /** Khối cấu hình `services.{key}` chứa client_id và client_secret. */
    abstract protected function configKey(): string;

    /** @return array<string, string> tham số riêng của nhà cung cấp trên URL ủy quyền */
    protected function extraAuthorizeParameters(): array
    {
        return [];
    }

    protected function clientId(): string
    {
        return (string) config("services.{$this->configKey()}.client_id");
    }

    protected function clientSecret(): string
    {
        return (string) config("services.{$this->configKey()}.client_secret");
    }

    protected function hasCredentials(): bool
    {
        return filled($this->clientId()) && filled($this->clientSecret());
    }

    public function authorizationUrl(string $state, string $redirectUri): string
    {
        return $this->authorizeEndpoint().'?'.http_build_query([
            'client_id' => $this->clientId(),
            'redirect_uri' => $redirectUri,
            'response_type' => 'code',
            'scope' => $this->scope(),
            'state' => $state,
            ...$this->extraAuthorizeParameters(),
        ], '', '&', PHP_QUERY_RFC3986);
    }

    /** @throws OAuthTokenException */
    public function exchangeCode(string $code, string $redirectUri): OAuthTokens
    {
        return $this->requestToken([
            'grant_type' => 'authorization_code',
            'code' => $code,
            'redirect_uri' => $redirectUri,
        ]);
    }

    /** @throws OAuthTokenException */
    public function refreshTokens(string $refreshToken): OAuthTokens
    {
        return $this->requestToken([
            'grant_type' => 'refresh_token',
            'refresh_token' => $refreshToken,
        ]);
    }

    /**
     * @param  array<string, string>  $parameters
     *
     * @throws OAuthTokenException
     */
    private function requestToken(array $parameters): OAuthTokens
    {
        try {
            $response = Http::asForm()->timeout(20)->post($this->tokenEndpoint(), [
                'client_id' => $this->clientId(),
                'client_secret' => $this->clientSecret(),
                'scope' => $this->scope(),
                ...$parameters,
            ]);
        } catch (ConnectionException $exception) {
            throw new OAuthTokenException('token endpoint unreachable: '.$exception->getMessage(), false, $exception);
        }

        $tokens = $response->successful() ? OAuthTokens::fromTokenResponse((array) $response->json()) : null;

        if ($tokens === null || $tokens->accessToken === '') {
            $error = (string) $response->json('error', 'unknown_error');

            // invalid_grant: refresh token bị thu hồi/hết hạn/đổi mật khẩu — phải kết nối lại.
            throw new OAuthTokenException("token request failed: {$error}", in_array($error, ['invalid_grant', 'unauthorized_client', 'invalid_client'], true) || $response->status() === 401);
        }

        return $tokens;
    }
}
