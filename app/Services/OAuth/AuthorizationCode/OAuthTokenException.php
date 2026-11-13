<?php

namespace App\Services\OAuth\AuthorizationCode;

use RuntimeException;
use Throwable;

/** Token endpoint từ chối hoặc không gọi được; `revoked` = quyền đã mất, người dùng phải cấp lại. */
final class OAuthTokenException extends RuntimeException
{
    public function __construct(string $message, public readonly bool $revoked = false, ?Throwable $previous = null)
    {
        parent::__construct($message, 0, $previous);
    }
}
