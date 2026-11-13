<?php

namespace App\Http\Controllers\App;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\AccountUser;
use App\Services\Calendars\CalendarAccounts;
use App\Services\Calendars\CalendarProvider;
use App\Services\Calendars\CalendarProviderException;
use App\Services\Calendars\CalendarProviders;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Nối một tài khoản lịch bên ngoài vào trang Lịch. Bắt đầu trong phạm vi account, callback
 * ở URL cố định đã khai với nhà cung cấp; `state` một lần dùng giữ trong session chống CSRF.
 * Nối lại đúng tài khoản cũ thì cấp lại quyền cho dòng cũ.
 */
class CalendarOAuthController extends Controller
{
    private const SESSION_PREFIX = 'calendar_oauth_state.';

    public function __construct(private readonly CalendarAccounts $calendarAccounts) {}

    public function start(Request $request, Account $account, string $provider): RedirectResponse
    {
        $calendarProvider = $this->availableProvider($provider);

        $state = Str::random(48);
        $request->session()->put(self::SESSION_PREFIX.$state, [
            'account_id' => $account->id,
            'user_id' => $request->user()->id,
            'provider' => $provider,
        ]);

        return redirect()->away($calendarProvider->authorizationUrl($state, $this->redirectUri($provider)));
    }

    public function callback(Request $request, string $provider): RedirectResponse
    {
        $calendarProvider = $this->availableProvider($provider);
        $context = $request->session()->pull(self::SESSION_PREFIX.$request->string('state'));
        $user = $request->user();

        abort_unless(is_array($context) && $context['provider'] === $provider && $context['user_id'] === $user->id, 403);

        $account = Account::query()->findOrFail($context['account_id']);
        abort_unless(AccountUser::query()->where('account_id', $account->id)->where('user_id', $user->id)->exists(), 403);

        if ($request->filled('error') || ! $request->filled('code')) {
            return $this->backToCalendar($account, 'ERROR_DENIED');
        }

        try {
            $remote = $calendarProvider->connect((string) $request->string('code'), $this->redirectUri($provider));
            $this->calendarAccounts->connect($account, $user, $calendarProvider, $remote);
        } catch (CalendarProviderException $exception) {
            Log::warning("[CALENDAR OAUTH] {$provider} nối thất bại cho user {$user->id}: {$exception->getMessage()}");

            return $this->backToCalendar($account, $exception->revoked ? 'ERROR_SCOPE' : 'ERROR_FAILED');
        }

        return $this->backToCalendar($account, 'CONNECTED');
    }

    // Kết quả báo qua flash để URL trang Lịch sạch sau khi quay về.
    private function backToCalendar(Account $account, string $outcome): RedirectResponse
    {
        return redirect("/app/accounts/{$account->id}/calendar")->with('alert', __("calendars.{$outcome}"));
    }

    private function availableProvider(string $provider): CalendarProvider
    {
        $calendarProvider = CalendarProviders::find($provider);

        abort_unless($calendarProvider?->available(), 404);

        return $calendarProvider;
    }

    private function redirectUri(string $provider): string
    {
        // Ghép từ APP_URL (không theo host request): phải khớp từng ký tự với URI đã khai ở nhà cung cấp.
        return rtrim((string) config('app.url'), '/').route('calendar_oauth.callback', ['provider' => $provider], false);
    }
}
