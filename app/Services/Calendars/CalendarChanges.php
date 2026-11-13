<?php

namespace App\Services\Calendars;

/**
 * Một lượt đọc thay đổi của một lịch. `complete` = đây là toàn bộ lịch (lần đầu hoặc
 * đọc lại sau khi mốc hết hạn), sự kiện không có trong lượt này phải xoá khỏi bản sao.
 */
final class CalendarChanges
{
    /**
     * @param  list<RemoteEvent>  $events  sự kiện mới hoặc đã đổi
     * @param  list<string>  $removedIds  mã sự kiện đã huỷ/xoá ở nhà cung cấp
     */
    public function __construct(
        public readonly array $events,
        public readonly array $removedIds,
        public readonly string $nextSyncToken,
        public readonly bool $complete,
    ) {}
}
