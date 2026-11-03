<?php

namespace App\Http\Controllers\WebApi\Conversations;

use App\Finders\ConversationFinder;
use App\Http\Controllers\Controller;
use App\Http\Resources\ConversationResource;
use App\Models\Account;
use App\Models\AccountUser;
use App\Services\Conversations\ConversationReminders;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

// Mục "Đã hẹn nhắc" đầu danh sách hội thoại. Hẹn và bỏ hẹn đi qua toggle_status.
class ConversationRemindersController extends Controller
{
    public function __construct(private readonly ConversationReminders $reminders) {}

    public function index(Request $request, Account $account): JsonResponse
    {
        /** @var AccountUser $accountUser */
        $accountUser = $request->attributes->get('currentAccountUser');
        $visibleConversations = (new ConversationFinder($request->user(), $account, $accountUser, ['status' => 'all']))->listScope('all');

        return response()->json([
            'payload' => ConversationResource::collectionFor($this->reminders->in($visibleConversations)),
        ]);
    }
}
