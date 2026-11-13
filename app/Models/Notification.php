<?php

namespace App\Models;

use App\Events\DomainEvent;
use App\Events\EventType;
use App\Http\Resources\UserResource;
use App\Jobs\Notification\EmailNotificationJob;
use App\Jobs\Notification\PushNotificationJob;
use App\Jobs\Notification\RemoveDuplicateNotificationJob;
use App\Messaging\MessagePreview;
use App\Models\Concerns\SharesRequestModels;
use App\Models\Contracts\CalendarReminderSubject;
use App\Support\Notifications\DoNotDisturb;
use App\Support\RealtimePayload;
use Database\Factories\NotificationFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Support\Str;

class Notification extends Model
{
    /** @use HasFactory<NotificationFactory> */
    use HasFactory, SharesRequestModels;

    // NOTIFICATION_TYPES — thứ tự cũng là vị trí bit trong NotificationSetting.
    public const TYPES = [
        'conversation_creation' => 1,
        'conversation_assignment' => 2,
        'assigned_conversation_new_message' => 3,
        'conversation_mention' => 4,
        'participating_conversation_new_message' => 5,
        'sla_missed_first_response' => 6,
        'sla_missed_next_response' => 7,
        'sla_missed_resolution' => 8,
        'friend_request' => 9,
        'friend_request_accepted' => 10,
        'conversation_reminder' => 11,
        'note_due' => 12,
    ];

    // Người nhận tự hẹn thông báo này nên luôn được đẩy, không cần bật trong cài đặt.
    public const SELF_REQUESTED_PUSH_TYPES = ['conversation_reminder', 'note_due'];

    // Tin dùng làm nội dung xem trước của từng loại thông báo.
    private const PREVIEW_MESSAGE_SOURCES = [
        'conversation_creation' => 'first',
        'sla_missed_first_response' => 'first',
        'assigned_conversation_new_message' => 'secondary_actor',
        'participating_conversation_new_message' => 'secondary_actor',
        'conversation_mention' => 'secondary_actor',
        'conversation_assignment' => 'latest',
        'sla_missed_next_response' => 'latest',
        'sla_missed_resolution' => 'latest',
        'conversation_reminder' => 'latest',
    ];

    protected $fillable = [
        'account_id',
        'user_id',
        'notification_type',
        'primary_actor_type',
        'primary_actor_id',
        'secondary_actor_type',
        'secondary_actor_id',
        'read_at',
        'snoozed_until',
        'last_activity_at',
        'meta',
    ];

    protected function casts(): array
    {
        return [
            'read_at' => 'datetime',
            'snoozed_until' => 'datetime',
            'last_activity_at' => 'datetime',
            'meta' => 'array',
        ];
    }

    public static function typeValue(string $name): int
    {
        return self::TYPES[$name] ?? 0;
    }

    protected static function booted(): void
    {
        // set_last_activity_at (before_create): mốc hoạt động = lúc tạo.
        static::creating(function (Notification $notification) {
            $notification->last_activity_at ??= now();
            $notification->meta ??= [];
        });

        // Phát notification.created trước khi dọn bản trùng: event xoá bản trùng mang số chưa
        // đọc đã tính cả thông báo mới, tới trước thì tab đang mở hội thoại đó nháy số.
        static::created(function (Notification $notification) {
            DomainEvent::dispatch(EventType::NOTIFICATION_CREATED, ['notification' => $notification]);

            $notification->processDelivery();
        });

        static::updated(function (Notification $notification) {
            DomainEvent::dispatch(EventType::NOTIFICATION_UPDATED, ['notification' => $notification]);
        });

        // Payload phẳng thay vì model: job chạy sau khi bản ghi đã biến mất.
        static::deleted(function (Notification $notification) {
            DomainEvent::dispatch(EventType::NOTIFICATION_DELETED, [
                'notification_data' => [
                    'id' => $notification->id,
                    'user_id' => $notification->user_id,
                    'account_id' => $notification->account_id,
                ],
            ]);
        });
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(Account::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function primaryActor(): MorphTo
    {
        return $this->morphTo(__FUNCTION__, 'primary_actor_type', 'primary_actor_id');
    }

    public function secondaryActor(): MorphTo
    {
        return $this->morphTo(__FUNCTION__, 'secondary_actor_type', 'secondary_actor_id');
    }

    public function scopeUnread(Builder $query): Builder
    {
        return $query->whereNull('read_at');
    }

    // Lọc theo kênh: chỉ thông báo về hội thoại thuộc các kênh cho trước.
    /** @param  list<int>  $inboxIds */
    public function scopeForInboxes(Builder $query, array $inboxIds): Builder
    {
        return $query->where('primary_actor_type', (new Conversation)->getMorphClass())
            ->whereIn('primary_actor_id', Conversation::query()->select('id')->whereIn('inbox_id', $inboxIds));
    }

    // Đánh dấu đọc hàng loạt bằng một câu UPDATE rồi phát MỘT notification.updated mang
    // số chưa đọc cuối. Cập nhật từng bản ghi sẽ phát N event với số lùi dần; tab nhận
    // lệch thứ tự thì chuông và tiêu đề nháy số cũ.
    /** @param Builder<Notification> $query */
    public static function markAllRead(Builder $query): void
    {
        $unreadQuery = (clone $query)->unread();
        $latestNotificationId = (clone $unreadQuery)->orderByDesc('last_activity_at')->orderByDesc('id')->value('id');

        if ($latestNotificationId === null) {
            return;
        }

        $unreadQuery->update(['read_at' => now()]);

        DomainEvent::dispatch(EventType::NOTIFICATION_UPDATED, [
            'notification' => static::query()->findOrFail($latestNotificationId),
        ]);
    }

    public function typeName(): string
    {
        return array_flip(self::TYPES)[$this->notification_type] ?? '';
    }

    public function conversation(): ?Conversation
    {
        $actor = $this->primaryActor;

        return $actor instanceof Conversation ? $actor : null;
    }

    // Mục lịch (ghi chú hay sự kiện lịch ngoài) của thông báo "Lịch: tới hạn".
    public function reminderSubject(): ?CalendarReminderSubject
    {
        $actor = $this->primaryActor;

        return $actor instanceof CalendarReminderSubject ? $actor : null;
    }

    /**
     * Thông báo đẩy về máy mở tới đâu và gom vào ô nào trong khay. Ghi chú tới hạn mở tin gốc
     * (không có tin gốc thì mở sổ tay); thông báo kết bạn không đẩy về máy.
     *
     * @return array{tag: string, url: string}|null
     */
    public function pushDestination(): ?array
    {
        if ($subject = $this->reminderSubject()) {
            return ['tag' => "{$this->primary_actor_type}_{$this->primary_actor_id}", 'url' => $subject->reminderUrl()];
        }

        $conversation = $this->conversation();

        return $conversation === null ? null : [
            'tag' => "conversation_{$conversation->account_id}_{$conversation->display_id}",
            'url' => route('inbox_conversation', ['account' => $conversation->account_id, 'conversationId' => $conversation->display_id]),
        ];
    }

    // Payload đẩy qua Reverb — rút gọn qua RealtimePayload::class.
    public function pushEventData(): array
    {
        $payload = [
            'id' => $this->id,
            'notification_type' => $this->typeName(),
            'primary_actor_type' => $this->primary_actor_type,
            'primary_actor_id' => $this->primary_actor_id,
            'read_at' => $this->read_at?->toISOString(),
            'secondary_actor' => $this->secondaryActorPushData(),
            'user' => $this->user === null ? null : UserResource::pushEventData($this->user, $this->account),
            'created_at' => $this->created_at->getTimestamp(),
            'last_activity_at' => $this->last_activity_at?->getTimestamp(),
            'snoozed_until' => $this->snoozed_until?->toISOString(),
            'meta' => $this->meta ?? [],
            'account_id' => $this->account_id,
        ];

        $primaryActor = $this->primaryActor;

        if ($primaryActor === null) {
            return $payload;
        }

        return [
            ...$payload,
            'primary_actor' => match (true) {
                $primaryActor instanceof Friendship => RealtimePayload::notificationFriendshipActor($primaryActor, $this->friendshipCounterpart()),
                $primaryActor instanceof CalendarReminderSubject => $primaryActor->reminderPayload(),
                default => RealtimePayload::notificationPrimaryActor($primaryActor),
            },
            // TODO gốc: "Rename push_message_title to push_message_body" — hai khóa
            // cùng nội dung, FE đọc push_message_body.
            'push_message_title' => $this->pushMessageBody(),
            'push_message_body' => $this->pushMessageBody(),
            'message_preview' => $this->pushMessagePreview(),
        ];
    }

    public function pushMessageTitle(): string
    {
        $conversation = $this->conversation();
        $type = $this->typeName();

        return match ($type) {
            'conversation_creation' => __('notifications.notification_title.conversation_creation', [
                'display_id' => $conversation?->display_id,
                'inbox_name' => $conversation?->inbox->name,
            ]),
            'conversation_assignment',
            'assigned_conversation_new_message',
            'conversation_mention' => __("notifications.notification_title.$type", [
                'display_id' => $conversation?->display_id,
            ]),
            'participating_conversation_new_message' => __('notifications.notification_title.assigned_conversation_new_message', [
                'display_id' => $conversation?->display_id,
            ]),
            'sla_missed_first_response',
            'sla_missed_next_response',
            'sla_missed_resolution',
            'conversation_reminder' => __("notifications.notification_title.$type", [
                'display_id' => $conversation?->display_id,
            ]),
            'note_due' => __('notifications.notification_title.note_due'),
            'friend_request',
            'friend_request_accepted' => __("notifications.notification_title.$type", [
                'name' => $this->friendshipCounterpart()?->availableName(),
            ]),
            default => '',
        };
    }

    public function pushMessageBody(): string
    {
        // Tiền tố ": " = không có người gửi, để thẻ thông báo không in đậm chữ trước dấu hai chấm của ghi chú.
        if ($this->isNoteDue()) {
            return ': '.$this->pushMessagePreview();
        }

        if ($this->isFriendshipType()) {
            return $this->friendshipCounterpart()?->availableName().': '.$this->pushMessagePreview();
        }

        if (! array_key_exists($this->typeName(), self::PREVIEW_MESSAGE_SOURCES)) {
            return '';
        }

        return ($this->previewMessage()?->sender?->name ?? '').': '.$this->conversationPreview();
    }

    /**
     * Một mẫu cho mọi thông báo đẩy, như app chat: tiêu đề là ai hoặc ở đâu, nội dung là chuyện gì,
     * ảnh là avatar của cuộc trò chuyện hoặc người đó. Tin trong nhóm thì nội dung ghi kèm người viết.
     *
     * @return array{title: string, body: string, avatar: string}
     */
    public function pushHeadline(): array
    {
        if ($this->isNoteDue()) {
            return ['title' => __('notifications.note_due_title'), 'body' => $this->pushMessagePreview(), 'avatar' => ''];
        }

        if ($this->isFriendshipType()) {
            $counterpart = $this->friendshipCounterpart();

            return [
                'title' => (string) $counterpart?->availableName(),
                'body' => Str::ucfirst($this->pushMessagePreview()),
                'avatar' => (string) $counterpart?->avatarUrl(),
            ];
        }

        $contact = $this->conversation()?->contact;
        $chatName = trim((string) $contact?->name);

        if (! array_key_exists($this->typeName(), self::PREVIEW_MESSAGE_SOURCES) || $chatName === '') {
            return ['title' => $this->pushMessageTitle(), 'body' => $this->pushMessageBody(), 'avatar' => ''];
        }

        $author = $this->authorName($this->previewMessage());

        return [
            'title' => $chatName,
            'body' => $this->isReminder()
                ? $this->pushMessagePreview()
                : ($author !== '' && $author !== $chatName ? $author.': ' : '').$this->pushMessagePreview(),
            'avatar' => (string) $contact?->avatarUrl(),
        ];
    }

    // Người viết thật của tin: tin nhóm kênh ngoài ghi ở `content_attributes.sender`, còn lại là người gửi.
    private function authorName(?Message $message): string
    {
        $groupAuthor = $message?->content_attributes['sender'] ?? null;

        return trim((string) (is_array($groupAuthor) && filled($groupAuthor['name'] ?? null) ? $groupAuthor['name'] : $message?->sender?->name));
    }

    // Nội dung không kèm tên người gửi, cho chỗ đã hiện tên riêng (hộp báo tin mới).
    public function pushMessagePreview(): string
    {
        if ($this->isNoteDue()) {
            return (string) $this->reminderSubject()?->reminderText();
        }

        if ($this->isFriendshipType()) {
            return __("notifications.friendship.{$this->typeName()}");
        }

        if ($this->isReminder()) {
            return __('notifications.reminder_body', ['preview' => $this->conversationPreview()]);
        }

        return $this->conversationPreview();
    }

    private function conversationPreview(): string
    {
        return array_key_exists($this->typeName(), self::PREVIEW_MESSAGE_SOURCES)
            ? $this->messageContent($this->previewMessage())
            : '';
    }

    private function isReminder(): bool
    {
        return $this->typeName() === 'conversation_reminder';
    }

    private function isNoteDue(): bool
    {
        return $this->typeName() === 'note_due';
    }

    private function isFriendshipType(): bool
    {
        return in_array($this->typeName(), ['friend_request', 'friend_request_accepted'], true);
    }

    private function previewMessage(): ?Message
    {
        $conversation = $this->conversation();

        $actor = match (self::PREVIEW_MESSAGE_SOURCES[$this->typeName()] ?? null) {
            'first' => $conversation?->firstMessage,
            'secondary_actor' => $this->secondaryActor,
            'latest' => $this->lastIncomingOrOutgoingMessage($conversation),
            default => null,
        };

        return $actor instanceof Message ? $actor : null;
    }

    // Người còn lại của lời mời kết bạn (secondary_actor).
    public function friendshipCounterpart(): ?User
    {
        $actor = $this->secondaryActor;

        return $actor instanceof User ? $actor : null;
    }

    private function lastIncomingOrOutgoingMessage(?Conversation $conversation): ?Message
    {
        if ($conversation === null) {
            return null;
        }

        return $conversation->lastIncomingMessage ?? $conversation->lastOutgoingMessage;
    }

    // Cùng dòng xem trước với danh sách hội thoại: ảnh, tệp, sticker, tin thu hồi đều có chữ riêng.
    private function messageContent(?Message $message): string
    {
        $preview = $message === null ? '' : app(MessagePreview::class)->for($message);

        return $preview !== '' ? $preview : __('notifications.no_content');
    }

    private function secondaryActorPushData(): ?array
    {
        $actor = $this->secondaryActor;

        return $actor instanceof Message ? RealtimePayload::notificationSecondaryActor($actor) : null;
    }

    // process_notification_delivery: đẩy + email theo cài đặt, rồi dọn thông báo trùng.
    private function processDelivery(): void
    {
        if ($this->reachesUserBy('push')) {
            PushNotificationJob::dispatch($this->id);
        }

        if ($this->reachesUserBy('email')) {
            EmailNotificationJob::dispatch($this->id);
        }

        RemoveDuplicateNotificationJob::dispatch($this->id);
    }

    // Bật trong cài đặt và người nhận không đang tạm dừng/giờ yên lặng. Kiểm lại lúc job chạy vì job có thể chạy muộn.
    public function reachesUserBy(string $deliveryType): bool
    {
        return $this->userSubscribedTo($deliveryType) && ! DoNotDisturb::isActive($this->user);
    }

    public function userSubscribedTo(string $deliveryType): bool
    {
        if ($deliveryType === 'push' && in_array($this->typeName(), self::SELF_REQUESTED_PUSH_TYPES, true)) {
            return true;
        }

        $setting = NotificationSetting::query()
            ->where('account_id', $this->account_id)
            ->where('user_id', $this->user_id)
            ->first();

        return $setting?->hasFlag($deliveryType, $this->typeName()) ?? false;
    }
}
