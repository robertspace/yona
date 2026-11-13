<?php

namespace App\Http\Controllers\WebApi;

use App\Http\Controllers\Controller;
use App\Http\Resources\CalendarAccountResource;
use App\Models\Account;
use App\Services\Calendars\CalendarAccounts;
use App\Services\Calendars\CalendarProvider;
use App\Services\Calendars\CalendarProviders;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

// Tài khoản lịch bên ngoài người dùng đã nối, kèm nhà cung cấp còn nối thêm được.
class CalendarAccountsController extends Controller
{
    public function __construct(private readonly CalendarAccounts $calendarAccounts) {}

    public function index(Request $request, Account $account): JsonResponse
    {
        return response()->json([
            'accounts' => CalendarAccountResource::collection($this->calendarAccounts->of($account, $request->user()))->resolve(),
            'providers' => array_map(fn (CalendarProvider $provider) => [
                'key' => $provider->key(),
                'event_colors' => $provider->eventColors(),
                'connect_url' => route('calendar_oauth.start', ['account' => $account->id, 'provider' => $provider->key()], false),
            ], CalendarProviders::available()),
        ]);
    }

    public function destroy(Request $request, Account $account, int $calendarAccountId): JsonResponse
    {
        $this->calendarAccounts->disconnect($this->calendarAccounts->find($account, $request->user(), $calendarAccountId));

        return response()->json(null, 204);
    }
}
