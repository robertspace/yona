<?php

namespace App\Http\Controllers\WebApi\Conversations;

use App\Finders\ConversationFinder;
use App\Http\Controllers\Controller;
use App\Http\Resources\ConversationResource;
use App\Models\Account;
use App\Models\AccountUser;
use App\Models\Conversation;
use App\Services\Conversations\AwaitingTheirReply;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

// Dải "bạn đang đợi họ" đầu danh sách hội thoại.
class AwaitingTheirRepliesController extends Controller
{
    public function __construct(private readonly AwaitingTheirReply $awaitingTheirReply) {}

    public function index(Request $request, Account $account): JsonResponse
    {
        return response()->json([
            'payload' => ConversationResource::collectionFor($this->awaitingTheirReply->in($this->visibleConversations($request, $account), $request->user())),
        ]);
    }

    public function destroyAll(Request $request, Account $account): Response
    {
        $this->awaitingTheirReply->dismissAll($this->visibleConversations($request, $account), $request->user());

        return response()->noContent();
    }

    public function destroy(Request $request, Account $account, int $conversationId): Response
    {
        $this->awaitingTheirReply->dismiss($this->fetchConversationForUser($request, $account, $conversationId), $request->user());

        return response()->noContent();
    }

    /** @return Builder<Conversation> */
    private function visibleConversations(Request $request, Account $account): Builder
    {
        /** @var AccountUser $accountUser */
        $accountUser = $request->attributes->get('currentAccountUser');

        return (new ConversationFinder($request->user(), $account, $accountUser, ['status' => 'open']))->listScope('all');
    }
}
