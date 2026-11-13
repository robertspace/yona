<?php

namespace App\Services\Calendars;

use App\Jobs\Calendars\SyncCalendarJob;
use App\Models\Account;
use App\Models\Calendar;
use App\Models\CalendarAccount;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/** Các tài khoản lịch một người đã nối và danh sách lịch của từng tài khoản. */
final class CalendarAccounts
{
    /** @return Collection<int, CalendarAccount> */
    public function of(Account $account, User $user): Collection
    {
        return CalendarAccount::query()
            ->where('account_id', $account->id)
            ->where('user_id', $user->id)
            ->with(['calendars' => fn ($query) => $query->orderByDesc('is_primary')->orderBy('name')])
            ->orderBy('created_at')
            ->get();
    }

    public function find(Account $account, User $user, int $calendarAccountId): CalendarAccount
    {
        return CalendarAccount::query()
            ->where('account_id', $account->id)
            ->where('user_id', $user->id)
            ->findOrFail($calendarAccountId);
    }

    public function findCalendar(Account $account, User $user, int $calendarId): Calendar
    {
        return Calendar::query()
            ->whereHas('calendarAccount', fn ($query) => $query->where('account_id', $account->id)->where('user_id', $user->id))
            ->findOrFail($calendarId);
    }

    /**
     * Nối mới, hoặc cấp lại quyền cho tài khoản đã nối (cùng tài khoản ở nhà cung cấp thì
     * cập nhật dòng cũ, giữ nguyên lịch và tuỳ chỉnh của người dùng).
     *
     * @throws CalendarProviderException
     */
    public function connect(Account $account, User $user, CalendarProvider $provider, RemoteCalendarAccount $remote): CalendarAccount
    {
        $calendarAccount = CalendarAccount::query()->firstOrNew([
            'user_id' => $user->id,
            'provider' => $provider->key(),
            'external_id' => $remote->externalId,
        ]);

        $calendarAccount->fill([
            'account_id' => $account->id,
            'email' => $remote->email,
            'display_name' => $remote->displayName,
            'credentials' => $remote->credentials,
            'status' => CalendarAccount::STATUS_ACTIVE,
            'last_error' => null,
        ])->save();

        $this->refreshCalendars($calendarAccount);
        $calendarAccount->calendars()->where('is_visible', true)->pluck('id')->each(fn (int $calendarId) => SyncCalendarJob::dispatch($calendarId));

        return $calendarAccount;
    }

    /**
     * Đọc lại danh sách lịch: lịch mới thêm vào (hiện theo mặc định của nhà cung cấp),
     * lịch đã có cập nhật tên/quyền nhưng giữ màu và bật/tắt người dùng đã chọn, lịch đã mất thì xoá.
     *
     * @throws CalendarProviderException
     */
    public function refreshCalendars(CalendarAccount $calendarAccount): void
    {
        $remoteCalendars = $this->call($calendarAccount, fn (CalendarProvider $provider) => $provider->calendars($calendarAccount));

        DB::transaction(function () use ($calendarAccount, $remoteCalendars) {
            $existing = $calendarAccount->calendars()->get()->keyBy('external_id');

            foreach ($remoteCalendars as $remote) {
                $calendar = $existing->get($remote->externalId) ?? new Calendar([
                    'calendar_account_id' => $calendarAccount->id,
                    'external_id' => $remote->externalId,
                    'color' => $remote->color,
                    'is_visible' => $remote->shownByDefault,
                ]);

                $calendar->fill([
                    'name' => $remote->name,
                    'timezone' => $remote->timezone,
                    'access_role' => $remote->accessRole,
                    'is_primary' => $remote->isPrimary,
                ])->save();
            }

            $remoteIds = array_map(fn (RemoteCalendar $remote) => $remote->externalId, $remoteCalendars);
            $calendarAccount->calendars()->whereNotIn('external_id', $remoteIds)->get()->each(function (Calendar $calendar) {
                $this->watches()->stop($calendar);
                $calendar->delete();
            });
        });

        $calendarAccount->unsetRelation('calendars');
    }

    /** @param  array{is_visible?: bool, color?: string}  $attributes */
    public function updateCalendar(Calendar $calendar, array $attributes): Calendar
    {
        $calendar->fill(array_intersect_key($attributes, array_flip(['is_visible', 'color'])));
        $visibilityChanged = $calendar->isDirty('is_visible');
        $calendar->save();

        // Lịch vừa bật thì đọc thay đổi trong lúc tắt; vừa tắt thì thôi nghe báo thay đổi.
        if ($visibilityChanged) {
            $calendar->is_visible ? SyncCalendarJob::dispatch($calendar->id) : $this->watches()->stop($calendar);
        }

        return $calendar;
    }

    public function disconnect(CalendarAccount $calendarAccount): void
    {
        $calendarAccount->calendars()->get()->each(fn (Calendar $calendar) => $this->watches()->stop($calendar));
        CalendarProviders::forAccount($calendarAccount)?->disconnect($calendarAccount);
        $calendarAccount->delete();
    }

    /**
     * Mọi lệnh gọi nhà cung cấp đi qua đây: quyền đã mất thì đánh dấu cần kết nối lại.
     *
     * @template TResult
     *
     * @param  callable(CalendarProvider): TResult  $operation
     * @return TResult
     *
     * @throws CalendarProviderException
     */
    public function call(CalendarAccount $calendarAccount, callable $operation): mixed
    {
        $provider = CalendarProviders::forAccount($calendarAccount)
            ?? throw new CalendarProviderException("unknown calendar provider {$calendarAccount->provider}");

        try {
            return $operation($provider);
        } catch (CalendarProviderException $exception) {
            if ($exception->revoked) {
                $calendarAccount->forceFill([
                    'status' => CalendarAccount::STATUS_NEEDS_REAUTH,
                    'last_error' => $exception->getMessage(),
                ])->save();
            }

            throw $exception;
        }
    }

    // Lấy lúc dùng: CalendarWatches cũng cần CalendarAccounts, tiêm qua constructor sẽ thành vòng.
    private function watches(): CalendarWatches
    {
        return app(CalendarWatches::class);
    }
}
