<?php

namespace App\Jobs\Integrations\YonaAgent;

use App\Jobs\ApplicationJob;
use App\Services\Integrations\YonaAgent\ReplyPublisher;

class PublishAgentReplyJob extends ApplicationJob
{
    public int $tries = 3;

    /** @param  array<string, mixed>  $event */
    public function __construct(public readonly array $event)
    {
        $this->onQueue('high');
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return [5, 30];
    }

    public function handle(ReplyPublisher $publisher): void
    {
        $publisher->publish($this->event);
    }
}
