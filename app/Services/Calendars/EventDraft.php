<?php

namespace App\Services\Calendars;

use Carbon\CarbonImmutable;

/**
 * Nội dung một sự kiện người dùng soạn ở Yona, dạng trung tính để driver dịch sang nhà cung cấp.
 * Cả ngày: `endsAt` là nửa đêm sau ngày cuối (mốc không tính), như bản sao đang lưu.
 */
final class EventDraft
{
    /**
     * @param  list<array{email: string, response?: string}>  $attendees  khách đã có giữ câu trả lời của họ
     * @param  array{use_default: bool, minutes: list<int>}  $reminders
     * @param  list<string>|null  $recurrence  dòng RRULE/EXDATE; null = không đổi quy tắc lặp
     * @param  bool|null  $withMeeting  null = giữ nguyên phòng họp đang có
     */
    public function __construct(
        public readonly string $title,
        public readonly ?string $description,
        public readonly ?string $location,
        public readonly CarbonImmutable $startsAt,
        public readonly CarbonImmutable $endsAt,
        public readonly bool $allDay,
        public readonly string $timezone,
        public readonly ?string $color,
        public readonly array $attendees,
        public readonly array $reminders,
        public readonly ?array $recurrence,
        public readonly ?bool $withMeeting,
    ) {}

    /**
     * Danh sách khách gửi đi: khách đã có giữ câu trả lời của họ, khách mới chưa trả lời.
     *
     * @param  list<string>  $emails
     * @param  list<array{email: string, response?: string}>  $current
     * @return list<array{email: string, response?: string}>
     */
    public static function attendeesFrom(array $emails, array $current): array
    {
        $responses = collect($current)->mapWithKeys(fn (array $attendee) => [mb_strtolower($attendee['email']) => $attendee['response'] ?? null]);

        return array_values(array_map(
            fn (string $email) => array_filter(['email' => $email, 'response' => $responses->get(mb_strtolower($email))]),
            array_unique($emails),
        ));
    }

    /** @param  array<string, mixed>  $changes */
    public function with(array $changes): self
    {
        return new self(...[...get_object_vars($this), ...$changes]);
    }
}
