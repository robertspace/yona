<?php

namespace App\Http\Controllers\WebApi\Conversations;

use App\Finders\ConversationFinder;
use App\Http\Controllers\Controller;
use App\Http\Resources\ConversationResource;
use App\Models\Account;
use App\Models\AccountUser;
use App\Services\Conversations\AwaitingReply;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

// Dải "đang chờ bạn trả lời" đầu danh sách hội thoại.
class AwaitingRepliesController extends Controller
{
    public function __construct(private readonly AwaitingReply $awaitingReply) {}

    public function index(Request $request, Account $account): JsonResponse
    {
        /** @var AccountUser $accountUser */
        $accountUser = $request->attributes->get('currentAccountUser');
        $visibleConversations = (new ConversationFinder($request->user(), $account, $accountUser, ['status' => 'open']))->listScope('all');

        return response()->json([
            'payload' => ConversationResource::collectionFor($this->awaitingReply->in($visibleConversations)),
        ]);
    }

    public function destroy(Request $request, Account $account, int $conversationId): Response
    {
        $this->awaitingReply->dismiss($this->fetchConversationForUser($request, $account, $conversationId));

        return response()->noContent();
    }
}
