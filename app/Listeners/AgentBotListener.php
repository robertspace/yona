<?php

namespace App\Listeners;

use App\Events\DomainEvent;
use App\Events\EventType;
use App\Http\Resources\ConversationResource;
use App\Http\Resources\MessageResource;
use App\Jobs\AgentBots\WebhookJob;
use App\Models\AgentBot;
use App\Models\ContactInbox;
use App\Models\Conversation;
use App\Models\Inbox;
use App\Models\Message;
use App\Services\AgentBots\InProcessBotReceiver;
use App\Services\Webhooks\Trigger;
use Closure;
use Illuminate\Support\Str;

// Bot được cấu hình ở tài khoản, chỉ nhận sự kiện trên các kênh đang bật.
class AgentBotListener extends BaseListener
{
    public function handle(DomainEvent $event): void
    {
        match ($event->type) {
            EventType::CONVERSATION_RESOLVED => $this->conversationEvent($event, 'conversation_resolved', false),
            EventType::CONVERSATION_OPENED => $this->conversationEvent($event, 'conversation_opened', false),
            EventType::CONVERSATION_STATUS_CHANGED => $this->conversationEvent($event, 'conversation_status_changed', true),
            EventType::CONVERSATION_UPDATED => $this->conversationEvent($event, 'conversation_updated', true),
            EventType::MESSAGE_CREATED => $this->messageEvent($event, 'message_created'),
            EventType::MESSAGE_UPDATED => $this->messageEvent($event, 'message_updated'),
            EventType::WEBWIDGET_TRIGGERED => $this->webwidgetTriggered($event),
            default => null,
        };
    }

    private function conversationEvent(DomainEvent $event, string $eventName, bool $withChangedAttributes): void
    {
        /** @var Conversation $conversation */
        [$conversation] = $this->extractConversationAndAccount($event);

        $this->dispatchToBots($conversation->inbox, fn () => [
            ...ConversationResource::webhookData($conversation),
            'event' => $eventName,
            ...($withChangedAttributes ? ['changed_attributes' => $this->extractChangedAttributes($event)] : []),
        ]);
    }

    private function messageEvent(DomainEvent $event, string $eventName): void
    {
        /** @var Message $message */
        [$message] = $this->extractMessageAndAccount($event);

        if (! $message->isWebhookSendable()) {
            return;
        }

        $this->dispatchToBots(
            $message->inbox,
            fn () => [...MessageResource::webhookData($message), 'event' => $eventName],
        );

        $this->dispatchToThreadViewBots($message, $eventName);
    }

    /**
     * Tin của luồng dùng chung chỉ lưu ở hội thoại gốc; bot của hộp thư mỗi thành viên nhận
     * tin theo góc nhìn dòng của thành viên đó (hội thoại, account, chiều tin của dòng đó).
     */
    private function dispatchToThreadViewBots(Message $message, string $eventName): void
    {
        $viewsWithBots = Conversation::query()
            ->where('thread_conversation_id', $message->conversation_id)
            ->whereHas('threadMembership', fn ($membership) => $membership->whereNull('left_at'))
            ->whereHas('inbox', fn ($inboxes) => $inboxes->withActiveBot())
            ->with(['inbox.agentBot', 'threadConversation', 'threadMembership'])
            ->get();

        foreach ($viewsWithBots as $view) {
            $presented = $view->presentMessage($message);

            $this->dispatchToBots(
                $view->inbox,
                fn () => [...MessageResource::webhookData($presented), 'event' => $eventName],
            );
        }
    }

    private function webwidgetTriggered(DomainEvent $event): void
    {
        /** @var ContactInbox $contactInbox */
        $contactInbox = $event->data['contact_inbox'];

        $this->dispatchToBots($contactInbox->inbox, fn () => [
            ...$contactInbox->webhookData(),
            'event' => 'webwidget_triggered',
            'event_info' => $event->data['event_info'] ?? null,
        ]);
    }

    /** @return list<AgentBot> */
    private function agentBotsFor(Inbox $inbox): array
    {
        return $inbox->activeBot() ? [$inbox->agentBot] : [];
    }

    /**
     * Payload chỉ dựng khi có bot nhận — phần lớn hộp thư không gắn bot nào.
     *
     * @param  Closure(): array<string, mixed>  $buildPayload
     */
    private function dispatchToBots(Inbox $inbox, Closure $buildPayload): void
    {
        $payload = null;

        foreach ($this->agentBotsFor($inbox) as $agentBot) {
            if (blank($agentBot->outgoing_url)) {
                continue;
            }

            $receiver = $this->inProcessReceiverFor($agentBot);

            if ($receiver !== null) {
                $receiver->receive($agentBot, $payload ??= $buildPayload());

                continue;
            }

            WebhookJob::dispatch(
                $agentBot->outgoing_url,
                $payload ??= $buildPayload(),
                Trigger::TYPE_AGENT_BOT,
                $agentBot->secret,
                (string) Str::uuid(),
            );
        }
    }

    private function inProcessReceiverFor(AgentBot $agentBot): ?InProcessBotReceiver
    {
        foreach (app()->tagged(InProcessBotReceiver::TAG) as $receiver) {
            if ($receiver->accepts($agentBot)) {
                return $receiver;
            }
        }

        return null;
    }
}
