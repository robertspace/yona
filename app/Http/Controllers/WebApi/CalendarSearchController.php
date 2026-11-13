<?php

namespace App\Http\Controllers\WebApi;

use App\Http\Controllers\Controller;
use App\Http\Resources\CalendarEventResource;
use App\Http\Resources\NoteResource;
use App\Models\Account;
use App\Services\Calendars\CalendarEvents;
use App\Services\Notebook\Notebook;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

// Ô tìm của trang Lịch: ghi chú và sự kiện các lịch đang hiện, gần hôm nay nhất trước.
class CalendarSearchController extends Controller
{
    private const LIMIT = 30;

    public function __invoke(Request $request, Account $account, Notebook $notebook, CalendarEvents $events): JsonResponse
    {
        $text = trim((string) $request->validate(['q' => ['required', 'string', 'max:200']])['q']);
        $user = $request->user();

        return response()->json([
            'notes' => NoteResource::collection($notebook->search($account, $user, $text, self::LIMIT))->resolve(),
            'events' => CalendarEventResource::collection($events->search($account, $user, $text, self::LIMIT))->resolve(),
        ]);
    }
}
