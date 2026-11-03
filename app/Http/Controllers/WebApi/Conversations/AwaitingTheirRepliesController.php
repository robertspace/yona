<?php

namespace App\Http\Controllers\WebApi\Conversations;

use App\Finders\ConversationFinder;
use App\Http\Controllers\Controller;
use App\Http\Resources\ConversationResource;
use App\Models\Account;
use App\Models\AccountUser;
use App\Services\Conversations\AwaitingTheirReply;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

// Dải "bạn đang đợi họ" đầu danh sách hội thoại.
class AwaitingTheirRepliesController extends Controller
{
    public function __construct(private readonly AwaitingTheirReply $awaitingTheirReply) {}

    public function index(Request $request, Account $account): JsonResponse
    {
        /** @var AccountUser $accountUser */
        $accountUser = $request->attributes->get('currentAccountUser');
        $visibleConversations = (new ConversationFinder($request->user(), $account, $accountUser, ['status' => 'open']))->listScope('all');

        return response()->json([
            'payload' => ConversationResource::collectionFor($this->awaitingTheirReply->in($visibleConversations, $request->user())),
        ]);
    }

    public function destroy(Request $request, Account $account, int $conversationId): Response
    {
        $this->awaitingTheirReply->dismiss($this->fetchConversationForUser($request, $account, $conversationId), $request->user());

        return response()->noContent();
    }
}
