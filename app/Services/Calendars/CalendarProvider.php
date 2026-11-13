<?php

namespace App\Services\Calendars;

use App\Models\Calendar;
use App\Models\CalendarAccount;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;

/**
 * Giao kèo của một nhà cung cấp lịch. Lõi Calendars chỉ nói chuyện qua giao kèo này;
 * thêm nhà cung cấp = thêm một driver và một dòng trong CalendarProviders.
 */
interface CalendarProvider
{
    /** Khoá lưu ở `calendar_accounts.provider` và trên URL kết nối. */
    public function key(): string;

    public function available(): bool;

    /** @return list<string> màu riêng cho sự kiện nhà cung cấp hỗ trợ (mã hex), rỗng nếu sự kiện chỉ theo màu lịch */
    public function eventColors(): array;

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

    /**
     * Thay đổi của một lịch kể từ `$syncToken`; null thì đọc toàn bộ từ `$since`.
     *
     * @throws CalendarSyncTokenExpired
     * @throws CalendarProviderException
     */
    public function changes(CalendarAccount $calendarAccount, Calendar $calendar, ?string $syncToken, CarbonInterface $since): CalendarChanges;

    /**
     * Mở kênh để nhà cung cấp gọi `$address` mỗi khi lịch đổi, kèm `$token` để Yona nhận ra.
     *
     * @throws CalendarProviderException
     */
    public function watch(CalendarAccount $calendarAccount, Calendar $calendar, string $channelId, string $token, string $address): CalendarWatch;

    /** Đóng kênh báo thay đổi đang mở của lịch; lỗi phía nhà cung cấp bỏ qua (kênh tự hết hạn). */
    public function stopWatch(CalendarAccount $calendarAccount, Calendar $calendar): void;

    /** Đọc một lần gọi webhook; không phải lời gọi hợp lệ của nhà cung cấp thì null. */
    public function notification(Request $request): ?CalendarNotification;

    /**
     * Sự kiện (hoặc sự kiện gốc của chuỗi lặp) kèm quy tắc lặp.
     *
     * @throws CalendarProviderException
     */
    public function event(CalendarAccount $calendarAccount, Calendar $calendar, string $externalId): RemoteEvent;

    /** @throws CalendarProviderException */
    public function createEvent(CalendarAccount $calendarAccount, Calendar $calendar, EventDraft $draft, bool $notifyGuests): RemoteEvent;

    /**
     * Ghi đè các trường soạn được của sự kiện. Có `$unchangedSince` thì chỉ ghi khi sự kiện chưa đổi
     * ở nhà cung cấp sau mốc đó (lần Yona đọc gần nhất).
     *
     * @throws CalendarEventConflict
     * @throws CalendarProviderException
     */
    public function updateEvent(CalendarAccount $calendarAccount, Calendar $calendar, string $externalId, EventDraft $draft, bool $notifyGuests, ?CarbonInterface $unchangedSince): RemoteEvent;

    /** @throws CalendarProviderException */
    public function deleteEvent(CalendarAccount $calendarAccount, Calendar $calendar, string $externalId, bool $notifyGuests): void;

    /**
     * Chuyển sự kiện sang lịch khác trong cùng tài khoản.
     *
     * @throws CalendarProviderException
     */
    public function moveEvent(CalendarAccount $calendarAccount, Calendar $from, Calendar $to, string $externalId): RemoteEvent;

    /**
     * Trả lời lời mời thay chủ tài khoản: một trong accepted, declined, tentative.
     *
     * @throws CalendarProviderException
     */
    public function respond(CalendarAccount $calendarAccount, Calendar $calendar, string $externalId, string $response): RemoteEvent;
}
