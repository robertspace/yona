<?php

namespace App\Services\Calendars;

use App\Models\CalendarAccount;

/**
 * Giao kèo của một nhà cung cấp lịch. Lõi Calendars chỉ nói chuyện qua giao kèo này;
 * thêm nhà cung cấp = thêm một driver và một dòng trong CalendarProviders.
 */
interface CalendarProvider
{
    /** Khoá lưu ở `calendar_accounts.provider` và trên URL kết nối. */
    public function key(): string;

    public function available(): bool;

    public function authorizationUrl(string $state, string $redirectUri): string;

    /** @throws CalendarProviderException */
    public function connect(string $code, string $redirectUri): RemoteCalendarAccount;

    /**
     * @return list<RemoteCalendar>
     *
     * @throws CalendarProviderException
     */
    public function calendars(CalendarAccount $calendarAccount): array;

    /** Thu hồi quyền đã cấp; lỗi phía nhà cung cấp không chặn việc gỡ ở Yona. */
    public function disconnect(CalendarAccount $calendarAccount): void;
}
