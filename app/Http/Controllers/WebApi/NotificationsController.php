<?php

namespace App\Http\Controllers\WebApi;

use App\Finders\NotificationFinder;
use App\Http\Controllers\Controller;
use App\Http\Resources\NotificationResource;
use App\Jobs\Notification\DeleteNotificationJob;
use App\Models\Account;
use App\Models\Conversation;
use App\Models\Friendship;
use App\Models\Note;
use App\Models\Notification;
use App\Services\Conversations\UnreadCounts\AttentionCounter;
use App\Services\Conversations\UnreadCounts\UnreadConversations;
use App\Support\DateRangeHelper;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

// Port từ Api::V1::Accounts::NotificationsController.
class NotificationsController extends Controller
{
    public function index(Request $request, Account $account): JsonResponse
    {
        $finder = $this->finder($request, $account);

        return response()->json([
            'data' => [
                'meta' => [
                    'unread_count' => (new AttentionCounter($account, $request->user()))->count(),
                    'count' => $finder->count(),
                    'current_page' => $finder->currentPage(),
                ],
                'payload' => NotificationResource::collectionFor($finder->notifications()),
            ],
        ]);
    }

    // Số trên chuông kèm phần chia theo kênh cho badge từng kênh ở sidebar.
    public function unreadCounts(Request $request, Account $account): JsonResponse
    {
        return response()->json((new AttentionCounter($account, $request->user()))->payload());
    }

    // read_all: có primary_actor thì một hội thoại; không thì các kênh trong inbox_ids, hoặc toàn bộ account.
    public function readAll(Request $request, Account $account): Response
    {
        $query = $this->userNotifications($request, $account);
        $primaryActor = $this->primaryActor($request, $account);

        if ($primaryActor !== null) {
            $query->where('primary_actor_type', $primaryActor->getMorphClass())
                ->where('primary_actor_id', $primaryActor->id);
        } else {
            $inboxIds = $this->requestedInboxIds($request, $account);
            if ($inboxIds !== null) {
                $query->forInboxes($inboxIds);
            }
            // Chuông đếm cả hội thoại chưa đọc, nên "đã đọc" phải tắt cả chấm của chúng.
            UnreadConversations::markAllSeen($account, $request->user(), $request->attributes->get('currentAccountUser'), $inboxIds);
        }

        Notification::markAllRead($query);

        return response()->noContent(200);
    }

    public function update(Request $request, Account $account, int $notificationId): JsonResponse
    {
        $notification = $this->fetchNotification($request, $account, $notificationId);
        $notification->update(['read_at' => now()]);

        return response()->json((new NotificationResource($notification))->toArray($request));
    }

    public function unread(Request $request, Account $account, int $notificationId): JsonResponse
    {
        $notification = $this->fetchNotification($request, $account, $notificationId);
        $notification->update(['read_at' => null]);

        return response()->json((new NotificationResource($notification))->toArray($request));
    }

    public function destroy(Request $request, Account $account, int $notificationId): Response
    {
        $this->fetchNotification($request, $account, $notificationId)->delete();

        return response()->noContent(200);
    }

    public function destroyAll(Request $request, Account $account): Response
    {
        DeleteNotificationJob::dispatch(
            $request->user(),
            $account,
            $request->input('type') === DeleteNotificationJob::TYPE_READ
                ? DeleteNotificationJob::TYPE_READ
                : DeleteNotificationJob::TYPE_ALL,
            $this->requestedInboxIds($request, $account),
        );

        return response()->noContent(200);
    }

    // snooze: xoá dấu "vừa hết hoãn" để thẻ hiện lại mốc hoãn mới.
    public function snooze(Request $request, Account $account, int $notificationId): JsonResponse
    {
        $notification = $this->fetchNotification($request, $account, $notificationId);
        $snoozedUntil = $request->input('snoozed_until');

        if ($snoozedUntil !== null) {
            $notification->update([
                'snoozed_until' => DateRangeHelper::parseDateTime($snoozedUntil),
                'meta' => [...($notification->meta ?? []), 'last_snoozed_at' => null],
            ]);
        }

        return response()->json((new NotificationResource($notification))->toArray($request));
    }

    private function fetchNotification(Request $request, Account $account, int $notificationId): Notification
    {
        return $this->userNotifications($request, $account)->whereKey($notificationId)->firstOrFail();
    }

    /** @return Builder<Notification> */
    private function userNotifications(Request $request, Account $account)
    {
        return Notification::query()
            ->where('user_id', $request->user()->id)
            ->where('account_id', $account->id);
    }

    private function primaryActor(Request $request, Account $account): Conversation|Friendship|Note|null
    {
        $type = $request->input('primary_actor_type');
        $actorId = $request->input('primary_actor_id');

        return match ($type) {
            'Conversation' => $account->conversations()->find($actorId),
            'Friendship' => Friendship::query()->involving($request->user()->id)->find($actorId),
            'Note' => Note::query()->where('account_id', $account->id)->where('user_id', $request->user()->id)->find($actorId),
            default => null,
        };
    }

    /**
     * Bộ lọc kênh `inbox_ids[]`: null khi không gửi (mọi kênh); chỉ giữ kênh của account này,
     * nên gửi toàn id lạ thì lọc ra rỗng chứ không rơi về "mọi kênh".
     *
     * @return list<int>|null
     */
    private function requestedInboxIds(Request $request, Account $account): ?array
    {
        if (! $request->has('inbox_ids')) {
            return null;
        }

        $requestedIds = array_filter((array) $request->input('inbox_ids'), 'is_numeric');

        return $account->inboxes()->whereIn('id', $requestedIds)->pluck('id')->map(fn ($id) => (int) $id)->all();
    }

    private function finder(Request $request, Account $account): NotificationFinder
    {
        return new NotificationFinder($request->user(), $account, [
            'inbox_ids' => $this->requestedInboxIds($request, $account),
            'page' => $request->query('page'),
            'includes' => (array) $request->query('includes', []),
            'sort_order' => $request->query('sort_order'),
        ]);
    }
}
