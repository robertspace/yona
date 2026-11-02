<?php

namespace App\Http\Controllers\Api\Webhooks;

use App\Http\Controllers\Controller;
use App\Jobs\Integrations\YonaAgent\ForwardToAgentJob;
use App\Jobs\Integrations\YonaAgent\PublishAgentReplyJob;
use App\Models\AgentBot;
use App\Services\Integrations\YonaAgent\ConversationKey;
use App\Services\Integrations\YonaAgent\YonaAgentClient;
use App\Support\TimestampedSignature;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Hai đầu của bridge Yona ↔ Yona Agent. Cả hai kiểm chữ ký trên body thô trước khi đọc nội
 * dung, đẩy việc vào hàng đợi rồi trả 200 ngay.
 */
class YonaAgentController extends Controller
{
    /** Agent Bot của hộp thư báo sự kiện; chỉ tin người gửi vào mới chuyển cho agent. */
    public function botEvent(Request $request, AgentBot $agentBot, YonaAgentClient $client): JsonResponse
    {
        $body = $request->getContent();

        if (! TimestampedSignature::verify((string) $agentBot->secret, $request->header('X-Yona-Timestamp'), $body, $request->header('X-Yona-Signature'))) {
            return response()->json(['ok' => false], 401);
        }

        $payload = $request->json()->all();

        if (! $client->isConfigured()
            || ($payload['event'] ?? null) !== 'message_created'
            || ($payload['message_type'] ?? null) !== 'incoming'
            || ($payload['private'] ?? false) === true
            || ($payload['sender']['type'] ?? null) === 'agent_bot') {
            return response()->json(['ok' => true]);
        }

        $conversation = ConversationKey::resolve(($payload['account']['id'] ?? '').':'.($payload['conversation']['id'] ?? ''));

        if ($conversation !== null
            && $conversation->inbox->activeBot()
            && $conversation->inbox->agentBot?->id === $agentBot->id
            && ($agentBot->isSystemBot() || $conversation->account_id === $agentBot->account_id)) {
            ForwardToAgentJob::dispatch($conversation->id, (int) ($payload['id'] ?? 0), filled($payload['attachments'] ?? null));
        }

        return response()->json(['ok' => true]);
    }

    /** Agent báo sự kiện (tin trả lời, xin quyền…) cho client ký này. */
    public function agentEvent(Request $request, YonaAgentClient $client): JsonResponse
    {
        if (! $client->verifies(
            $request->header('x-agent-kid'),
            $request->header('x-agent-timestamp'),
            $request->getContent(),
            $request->header('x-agent-signature'),
        )) {
            return response()->json(['ok' => false], 401);
        }

        PublishAgentReplyJob::dispatch($request->json()->all());

        return response()->json(['ok' => true]);
    }
}
