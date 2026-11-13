<?php

namespace App\Services\OAuth\AuthorizationCode;

use Carbon\CarbonImmutable;

final class OAuthTokens
{
    public function __construct(
        public readonly string $accessToken,
        public readonly ?string $refreshToken,
        public readonly CarbonImmutable $expiresAt,
        public readonly ?string $email = null,
        public readonly ?string $subject = null,
        public readonly ?string $name = null,
        /** @var list<string> */
        public readonly array $grantedScopes = [],
    ) {}

    public function granted(string $scope): bool
    {
        return in_array($scope, $this->grantedScopes, true);
    }

    /** @param  array<string, mixed>  $payload  phản hồi của token endpoint */
    public static function fromTokenResponse(array $payload): self
    {
        $claims = self::idTokenClaims($payload['id_token'] ?? null);
        $email = $claims['email'] ?? $claims['preferred_username'] ?? $claims['upn'] ?? null;

        return new self(
            (string) ($payload['access_token'] ?? ''),
            filled($payload['refresh_token'] ?? null) ? (string) $payload['refresh_token'] : null,
            CarbonImmutable::now()->addSeconds(max(60, (int) ($payload['expires_in'] ?? 3600))),
            is_string($email) && filter_var($email, FILTER_VALIDATE_EMAIL) ? strtolower($email) : null,
            is_string($claims['sub'] ?? null) ? $claims['sub'] : null,
            is_string($claims['name'] ?? null) && trim($claims['name']) !== '' ? trim($claims['name']) : null,
            array_values(array_filter(explode(' ', (string) ($payload['scope'] ?? '')))),
        );
    }

    /**
     * id_token đến thẳng từ token endpoint qua TLS nên chỉ đọc claim, không kiểm chữ ký
     * (cách OpenID Connect cho phép với luồng authorization code).
     *
     * @return array<string, mixed>
     */
    private static function idTokenClaims(mixed $idToken): array
    {
        if (! is_string($idToken) || substr_count($idToken, '.') !== 2) {
            return [];
        }

        $claims = json_decode((string) base64_decode(strtr(explode('.', $idToken)[1], '-_', '+/'), true), true);

        return is_array($claims) ? $claims : [];
    }
}
