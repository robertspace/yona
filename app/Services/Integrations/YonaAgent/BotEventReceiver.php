<?php

namespace App\Services\Integrations\YonaAgent;

use App\Jobs\Integrations\YonaAgent\ForwardToAgentJob;
use App\Models\AgentBot;
use App\Services\AgentBots\InProcessBotReceiver;

/** Sự kiện của bot Yona Agent: chỉ tin người gửi vào mới chuyển cho agent. */
class BotEventReceiver implements InProcessBotReceiver
{
    public function __construct(private readonly YonaAgentClient $client) {}

    // Bot trỏ về chính đường webhook Yona Agent trên máy chủ này (so tên miền và đường dẫn, bỏ qua http/https).
    public function accepts(AgentBot $agentBot): bool
    {
        $url = (string) $agentBot->outgoing_url;

        return $agentBot->exists
            && parse_url($url, PHP_URL_HOST) === parse_url((string) config('app.url'), PHP_URL_HOST)
            && parse_url($url, PHP_URL_PATH) === route('webhooks.yona-agent.bot', $agentBot, false);
    }

    public function receive(AgentBot $agentBot, array $payload): void
    {
        if (! $this->client->isConfigured()
            || ($payload['event'] ?? null) !== 'message_created'
            || ($payload['message_type'] ?? null) !== 'incoming'
            || ($payload['private'] ?? false) === true
            || ($payload['sender']['type'] ?? null) === 'agent_bot') {
            return;
        }

        $conversation = ConversationKey::resolve(($payload['account']['id'] ?? '').':'.($payload['conversation']['id'] ?? ''));

        if ($conversation !== null
            && $conversation->inbox->activeBot()
            && $conversation->inbox->agentBot?->id === $agentBot->id
            && ($agentBot->isSystemBot() || $conversation->account_id === $agentBot->account_id)) {
            ForwardToAgentJob::dispatch($conversation->id, (int) ($payload['id'] ?? 0), filled($payload['attachments'] ?? null));
        }
    }
}
