<?php

namespace App\Services\Messages;

use App\Models\Conversation;
use App\Models\Message;
use Illuminate\Support\Facades\DB;

/**
 * Lịch của một hội thoại: mỗi ngày có tin (theo múi giờ người xem) kèm số tin và tin
 * đầu tiên của ngày đó, để mở lịch tháng và nhảy thẳng tới một ngày. Đọc qua
 * `visibleMessages()` nên hội thoại nhóm thấy đúng phần tin của thành viên.
 */
class ConversationCalendar
{
    /** @return list<array{date: string, count: int, first_message_id: int}> */
    public function activeDays(Conversation $conversation, string $timeZone): array
    {
        $messages = $conversation->visibleMessages()
            ->reorder()
            ->where('message_type', '!=', Message::TYPE_ACTIVITY)
            ->whereNotNull('platform_sent_at')
            ->select(['messages.id', 'messages.platform_sent_at'])
            ->selectRaw("((messages.platform_sent_at AT TIME ZONE 'UTC') AT TIME ZONE ?)::date AS local_day", [$timeZone]);

        return DB::query()
            ->fromSub($messages, 'dated')
            ->selectRaw("to_char(local_day, 'YYYY-MM-DD') AS day")
            ->selectRaw('count(*) AS message_count')
            ->selectRaw('(array_agg(id ORDER BY platform_sent_at, id))[1] AS first_message_id')
            ->groupBy('local_day')
            ->orderBy('local_day')
            ->get()
            ->map(fn (object $row) => [
                'date' => (string) $row->day,
                'count' => (int) $row->message_count,
                'first_message_id' => (int) $row->first_message_id,
            ])
            ->all();
    }
}
