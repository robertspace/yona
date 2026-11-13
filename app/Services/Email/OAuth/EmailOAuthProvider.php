<?php

namespace App\Services\Email\OAuth;

use App\Services\Email\MailServerException;
use App\Services\OAuth\AuthorizationCode\AuthorizationCodeClient;
use App\Services\OAuth\AuthorizationCode\OAuthTokenException;
use App\Services\OAuth\AuthorizationCode\OAuthTokens;

/**
 * Nhà cung cấp hộp thư nối bằng OAuth: khai máy chủ thư của mình, phần ủy quyền và
 * trao đổi token nằm ở AuthorizationCodeClient dùng chung.
 */
abstract class EmailOAuthProvider extends AuthorizationCodeClient
{
    /** Khoá lưu ở `channel_email.provider` và trên URL kết nối. */
    abstract public function key(): string;

    abstract public function available(): bool;

    abstract public function imapHost(): string;

    abstract public function smtpHost(): string;

    /** Tên hiển thị chủ hộp thư đã đặt ở nhà cung cấp, để thư gửi đi giữ đúng tên đó. Không lấy được thì null. */
    public function senderDisplayName(string $accessToken, string $email): ?string
    {
        return null;
    }

    /** @throws MailServerException  refresh token bị thu hồi/hết hạn thì là lỗi xác thực */
    public function refresh(string $refreshToken): OAuthTokens
    {
        try {
            return $this->refreshTokens($refreshToken);
        } catch (OAuthTokenException $exception) {
            throw new MailServerException(
                $exception->revoked ? MailServerException::AUTHENTICATION : MailServerException::CONNECTION,
                'imap',
                $this->imapHost(),
                993,
                $exception,
            );
        }
    }
}
