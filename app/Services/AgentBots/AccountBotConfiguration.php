<?php

namespace App\Services\AgentBots;

use App\Models\Account;
use App\Models\AgentBot;
use App\Models\Conversation;
use App\Models\Inbox;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class AccountBotConfiguration
{
    public function select(Account $account, ?int $botId): void
    {
        $bot = $botId === null ? null : AgentBot::query()->accessibleTo($account)->findOrFail($botId);
        $account->agentBot()->associate($bot);
    }

    public function configure(Account $account, ?int $botId): void
    {
        DB::transaction(function () use ($account, $botId) {
            $this->select($account, $botId);
            $account->save();
            $this->releaseObsoleteAssignments($account);
        });
    }

    public function setEnabled(Inbox $inbox, bool $enabled): void
    {
        if ($enabled && $inbox->account->agentBot === null) {
            throw ValidationException::withMessages(['enabled' => 'Superadmin cần cấu hình bot cho tài khoản trước.']);
        }

        DB::transaction(function () use ($inbox, $enabled) {
            $inbox->agent_bot_enabled = $enabled;
            $inbox->save();
            $this->releaseObsoleteAssignments($inbox->account, $inbox->id);
        });
    }

    public function releaseObsoleteAssignments(Account $account, ?int $inboxId = null): void
    {
        $assigned = $account->conversations()->whereNotNull('assignee_agent_bot_id')
            ->when($inboxId !== null, fn ($query) => $query->where('inbox_id', $inboxId));

        if ($account->agent_bot_id !== null) {
            $assigned->where(fn ($query) => $query
                ->where('assignee_agent_bot_id', '!=', $account->agent_bot_id)
                ->orWhereHas('inbox', fn ($inboxes) => $inboxes->where('agent_bot_enabled', false)));
        }

        $assigned->chunkById(100, function ($conversations) {
            foreach ($conversations as $conversation) {
                $conversation->assignee_agent_bot_id = null;

                if ($conversation->status === Conversation::STATUS_PENDING) {
                    $conversation->status = Conversation::STATUS_OPEN;
                    $conversation->waiting_since ??= now();
                }

                $conversation->save();
            }
        });
    }
}
