<?php

namespace App\Services\OAuth\AuthorizationCode;

/** Endpoint OAuth của Google dùng chung cho mọi ứng dụng cần refresh token (Gmail, Lịch). */
trait GoogleAuthorizationEndpoints
{
    protected function authorizeEndpoint(): string
    {
        return 'https://accounts.google.com/o/oauth2/v2/auth';
    }

    protected function tokenEndpoint(): string
    {
        return 'https://oauth2.googleapis.com/token';
    }

    // offline + consent: Google chỉ trả refresh token khi người dùng đồng ý lại.
    protected function extraAuthorizeParameters(): array
    {
        return ['access_type' => 'offline', 'prompt' => 'consent', 'include_granted_scopes' => 'true'];
    }
}
