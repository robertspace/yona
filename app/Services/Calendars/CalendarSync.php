<?php

namespace App\Services\Calendars;

use App\Jobs\ActionCableBroadcastJob;
use App\Models\Calendar;
use App\Models\CalendarEvent;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Giữ bản sao sự kiện của một lịch khớp với nhà cung cấp: lần đầu đọc toàn bộ từ một năm
 * trước, sau đó chỉ đọc thay đổi theo mốc đồng bộ; mốc hết hạn thì đọc lại toàn bộ.
 * Có thay đổi thì báo trình duyệt của chủ lịch tải lại.
 */
final class CalendarSync
{
    public const CHANGED_EVENT = 'calendar_events.changed';

    private const LOOKBACK_DAYS = 365;

    private const LOCK_SECONDS = 300;

    private const LOCK_WAIT_SECONDS = 30;

    private const ETAG_LOOKUP_CHUNK = 1000;

    private const UPSERT_CHUNK = 500;

    public function __construct(private readonly CalendarAccounts $calendarAccounts) {}

    /**
     * Một lịch chỉ một lượt đồng bộ chạy tại một lúc; lượt đến sau chờ lượt trước rồi đọc tiếp từ mốc mới.
     *
     * @throws CalendarProviderException
     */
    public function sync(Calendar $calendar): void
    {
        try {
            Cache::lock("calendars:sync:{$calendar->id}", self::LOCK_SECONDS)
                ->block(self::LOCK_WAIT_SECONDS, fn () => $this->syncUnlocked($calendar->fresh() ?? $calendar));
        } catch (LockTimeoutException) {
            // Lượt đang chạy sẽ thấy thay đổi này, hoặc lượt quét định kỳ kế tiếp.
        }
    }

    /** @throws CalendarProviderException */
    private function syncUnlocked(Calendar $calendar): void
    {
        $calendarAccount = $calendar->calendarAccount;
        $since = now()->subDays(self::LOOKBACK_DAYS);

        try {
            $changes = $this->calendarAccounts->call($calendarAccount, fn (CalendarProvider $provider) => $provider->changes($calendarAccount, $calendar, $calendar->sync_token, $since));
        } catch (CalendarSyncTokenExpired) {
            $changes = $this->calendarAccounts->call($calendarAccount, fn (CalendarProvider $provider) => $provider->changes($calendarAccount, $calendar, null, $since));
        }

        $changed = DB::transaction(function () use ($calendar, $changes) {
            $changed = $this->apply($calendar, $changes);
            $calendar->forceFill(['sync_token' => $changes->nextSyncToken ?: null, 'synced_at' => now()])->save();

            return $changed;
        });

        if ($changed) {
            $this->announceChanged($calendar);
        }
    }

    /** @return bool có dòng nào được thêm, sửa hoặc xoá */
    private function apply(Calendar $calendar, CalendarChanges $changes): bool
    {
        $storedEtags = $this->storedEtags($calendar, $changes);
        $now = now();

        // Ghi theo lô: chuỗi lặp vô hạn sinh hàng trăm lần lặp một lúc. Đi qua model để cột JSON/thời gian
        // được ép kiểu như khi lưu thường.
        $rows = collect($changes->events)
            ->reject(fn (RemoteEvent $remote) => ($storedEtags[$remote->externalId] ?? null) === $remote->etag)
            ->map(fn (RemoteEvent $remote) => (new CalendarEvent([...$remote->attributes(), 'calendar_id' => $calendar->id]))
                ->setCreatedAt($now)
                ->setUpdatedAt($now)
                ->getAttributes());

        foreach ($rows->chunk(self::UPSERT_CHUNK) as $chunk) {
            CalendarEvent::query()->upsert(
                $chunk->values()->all(),
                ['calendar_id', 'external_id'],
                array_values(array_diff(array_keys($chunk->first()), ['calendar_id', 'external_id', 'created_at', 'reminded_at', 'completed_at'])),
            );
        }

        $removed = $calendar->events();
        $removed = $changes->complete
            ? $removed->whereNotIn('external_id', array_map(fn (RemoteEvent $remote) => $remote->externalId, $changes->events))
            : $removed->whereIn('external_id', $changes->removedIds);

        return $removed->delete() > 0 || $rows->isNotEmpty();
    }

    /** @return array<string, string> etag đang lưu theo mã sự kiện, chỉ của các sự kiện trong lượt này */
    private function storedEtags(Calendar $calendar, CalendarChanges $changes): array
    {
        $etags = [];

        foreach (array_chunk($changes->events, self::ETAG_LOOKUP_CHUNK) as $chunk) {
            $etags += $calendar->events()
                ->whereIn('external_id', array_map(fn (RemoteEvent $remote) => $remote->externalId, $chunk))
                ->pluck('etag', 'external_id')
                ->all();
        }

        return $etags;
    }

    private function announceChanged(Calendar $calendar): void
    {
        $calendarAccount = $calendar->calendarAccount;
        $pubsubToken = $calendarAccount->user?->pubsub_token;

        if ($pubsubToken !== null) {
            ActionCableBroadcastJob::dispatch([$pubsubToken], self::CHANGED_EVENT, [
                'account_id' => $calendarAccount->account_id,
                'calendar_id' => $calendar->id,
            ]);
        }
    }
}
