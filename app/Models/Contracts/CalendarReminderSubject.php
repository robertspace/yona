<?php

namespace App\Models\Contracts;

/**
 * Một mục trên trang Lịch có thể nhắc giờ (ghi chú Yona, sự kiện lịch ngoài). Thông báo "Lịch: tới hạn"
 * chỉ nói chuyện qua giao kèo này, không cần biết mục đó đến từ đâu.
 */
interface CalendarReminderSubject
{
    /** Nội dung hiện trong thông báo. */
    public function reminderText(): string;

    /** Bấm thông báo đẩy thì mở tới đâu. */
    public function reminderUrl(): string;

    /** Thông tin mục gửi kèm thông báo cho giao diện (`primary_actor`). @return array<string, mixed> */
    public function reminderPayload(): array;
}
