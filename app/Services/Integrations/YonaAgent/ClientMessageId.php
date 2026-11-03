<?php

namespace App\Services\Integrations\YonaAgent;

use App\Models\Message;

/**
 * Mã tin phía Yona gửi kèm mỗi tin sang agent (`clientMessageId`). Agent trả lại đúng mã này trên câu trả lời
 * (`replyToClientMessageId`), nên trả lời được nối vào đúng tin gốc trong hộp thư.
 */
final class ClientMessageId
{
    private const PREFIX = 'yona:';

    public static function of(Message $message): string
    {
        return self::PREFIX.$message->id;
    }

    public static function messageIdOf(mixed $clientMessageId): ?int
    {
        if (! is_string($clientMessageId) || ! str_starts_with($clientMessageId, self::PREFIX)) {
            return null;
        }

        $id = substr($clientMessageId, strlen(self::PREFIX));

        return ctype_digit($id) ? (int) $id : null;
    }
}
