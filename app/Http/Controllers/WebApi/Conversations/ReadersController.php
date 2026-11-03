<?php

namespace App\Http\Controllers\WebApi\Conversations;

use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Services\Channels\ChannelActionRegistry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Ai bên kia đã đọc tới đâu, để khung chat đặt ảnh "đã xem" dưới đúng tin. Kênh không
 * báo đã xem thì danh sách rỗng.
 */
class ReadersController extends Controller
{
    public function index(Request $request, Account $account, int $conversationId): JsonResponse
    {
        $conversation = $this->fetchConversationForUser($request, $account, $conversationId);

        return response()->json([
            'payload' => ChannelActionRegistry::readReceiptsFor($conversation->inbox)?->readersOf($conversation) ?? [],
        ]);
    }
}
