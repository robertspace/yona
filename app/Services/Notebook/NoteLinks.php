<?php

namespace App\Services\Notebook;

use App\Models\Note;

// Đường mở một ghi chú từ ngoài sổ tay (thông báo đẩy): tin gốc nếu có, không thì màn sổ tay.
final class NoteLinks
{
    private const FOCUS_MESSAGE_PARAM = 'messageId';

    public function openUrl(Note $note): string
    {
        $conversation = $note->conversation;

        if ($conversation === null) {
            return route('notebook', ['account' => $note->account_id]);
        }

        $url = route('inbox_conversation', ['account' => $conversation->account_id, 'conversationId' => $conversation->display_id]);

        return $note->message_id === null ? $url : $url.'?'.http_build_query([self::FOCUS_MESSAGE_PARAM => $note->message_id]);
    }
}
