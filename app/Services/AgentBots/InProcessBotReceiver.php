<?php

namespace App\Services\AgentBots;

use App\Models\AgentBot;

/**
 * Bot do chính ứng dụng này phục vụ nhận sự kiện ngay trong tiến trình, không phải đi một vòng
 * HTTP ra internet rồi quay lại chính máy chủ này. Bot ngoài vẫn nhận qua webhook như thường.
 * Tích hợp nào phục vụ bot của mình thì đăng ký một receiver (tag `agent_bots.in_process_receivers`).
 */
interface InProcessBotReceiver
{
    public const TAG = 'agent_bots.in_process_receivers';

    public function accepts(AgentBot $agentBot): bool;

    /** @param  array<string, mixed>  $payload  đúng payload webhook bot sẽ nhận */
    public function receive(AgentBot $agentBot, array $payload): void;
}
