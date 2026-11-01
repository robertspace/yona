<?php

namespace App\Console\Commands;

use App\Models\AgentBot;
use App\Models\Inbox;
use App\Services\AgentBots\AccountBotConfiguration;
use Illuminate\Console\Command;

/**
 * Gắn Yona Agent vào một hộp thư: tạo (hoặc dùng lại) Agent Bot của account đó trỏ về
 * bridge, bật bot cho hộp thư, rồi in URL webhook để đặt làm callback bên agent. Chạy lại
 * nhiều lần không tạo bot thứ hai.
 */
class ConnectYonaAgent extends Command
{
    private const BOT_NAME = 'Yona Agent';

    protected $signature = 'yona-agent:connect {inbox : id hộp thư nhận tin cho trợ lý}';

    protected $description = 'Gắn Yona Agent vào một hộp thư qua Agent Bot và in URL webhook cho agent';

    public function handle(): int
    {
        $inbox = Inbox::query()->findOrFail((int) $this->argument('inbox'));

        $agentBot = AgentBot::query()->firstOrCreate(
            ['account_id' => $inbox->account_id, 'name' => self::BOT_NAME],
            ['description' => 'Bridge to Yona Agent'],
        );
        $agentBot->update(['outgoing_url' => route('webhooks.yona-agent.bot', $agentBot)]);

        $configuration = app(AccountBotConfiguration::class);
        $configuration->configure($inbox->account, $agentBot->id);
        $configuration->setEnabled($inbox, true);

        $this->info("Agent Bot #{$agentBot->id} đã gắn vào hộp thư #{$inbox->id} ({$inbox->name}).");
        $this->line('Bot gửi tin tới: '.$agentBot->outgoing_url);
        $this->line('Đặt callback bên agent: yona-agent client callback yona '.route('webhooks.yona-agent.events'));

        return self::SUCCESS;
    }
}
