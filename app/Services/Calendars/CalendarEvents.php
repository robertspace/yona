<?php

namespace App\Services\Calendars;

use App\Models\Account;
use App\Models\CalendarEvent;
use App\Models\User;
use App\Support\Database\LikePattern;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

/** Sự kiện của các lịch đã nối mà người dùng đang cho hiện. */
final class CalendarEvents
{
    // Đọc dư để sau khi gom chuỗi lặp vẫn đủ số kết quả.
    private const SEARCH_OVERFETCH = 10;

    /**
     * Sự kiện chạm vào khoảng [from, to): kéo dài qua khoảng cũng tính.
     *
     * @return Collection<int, CalendarEvent>
     */
    public function find(Account $account, User $user, int $eventId): CalendarEvent
    {
        return $this->ofUser($account, $user, visibleOnly: false)->with('calendar.calendarAccount')->findOrFail($eventId);
    }

    /**
     * Sự kiện có tiêu đề, địa điểm hoặc mô tả chứa chữ cần tìm, gần hôm nay nhất trước. Mỗi chuỗi
     * lặp chỉ lấy lần gần nhất, để một cuộc họp hằng tuần không chiếm hết kết quả.
     *
     * @return Collection<int, CalendarEvent>
     */
    public function search(Account $account, User $user, string $text, int $limit): Collection
    {
        $like = LikePattern::contains($text);

        return $this->ofUser($account, $user, visibleOnly: true)
            ->with('calendar.calendarAccount')
            ->where(fn (Builder $match) => $match->where('title', 'ilike', $like)->orWhere('location', 'ilike', $like)->orWhere('description', 'ilike', $like))
            ->orderByRaw('ABS(EXTRACT(EPOCH FROM (starts_at - ?)))', [now()])
            ->limit($limit * self::SEARCH_OVERFETCH)
            ->get()
            ->unique(fn (CalendarEvent $event) => $event->recurring_event_id ?? "single:{$event->id}")
            ->take($limit)
            ->values();
    }

    /** Đánh dấu xong chỉ ở Yona: nhà cung cấp không có trạng thái này, đồng bộ không ghi đè. */
    public function setCompleted(CalendarEvent $event, bool $completed): CalendarEvent
    {
        $event->forceFill(['completed_at' => $completed ? ($event->completed_at ?? now()) : null])->save();

        return $event;
    }

    public function between(Account $account, User $user, CarbonInterface $from, CarbonInterface $to): Collection
    {
        return $this->ofUser($account, $user, visibleOnly: true)
            ->with('calendar.calendarAccount')
            ->where('ends_at', '>', $from)
            ->where('starts_at', '<', $to)
            ->orderBy('starts_at')
            ->orderBy('id')
            ->get();
    }

    /** @return Builder<CalendarEvent> */
    private function ofUser(Account $account, User $user, bool $visibleOnly): Builder
    {
        return CalendarEvent::query()->whereHas('calendar', fn ($calendar) => $calendar
            ->when($visibleOnly, fn ($visible) => $visible->where('is_visible', true))
            ->whereHas('calendarAccount', fn ($calendarAccount) => $calendarAccount->where('account_id', $account->id)->where('user_id', $user->id)));
    }
}
