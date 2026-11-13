import { accountScopedUrl, conversationUrl } from 'dashboard/helper/URLHelper';
import { withFocusMessage } from 'dashboard/conversation/chatlist/listSearch';
import { dayKey, notebookUrl } from 'dashboard/notebook/notebookCalendar';
import type { NoteNotificationActor, NotificationRecord } from './types';

// Port từ store/modules/notifications/helpers.js + routes/dashboard/inbox/helpers/InboxViewHelpers.js.

export const INBOX_SORT_BY = { NEWEST: 'desc', OLDEST: 'asc' } as const;

export const INBOX_DISPLAY_BY = { SNOOZED: 'snoozed', READ: 'read' } as const;

export const INBOX_FILTER_TYPE = { STATUS: 'status', TYPE: 'type', SORT_ORDER: 'sort_order' } as const;

export const NOTIFICATION_TYPES_MAPPING: Record<string, [string, string]> = {
    CONVERSATION_MENTION: ['i-lucide-at-sign', 'text-n-blue-11'],
    CONVERSATION_ASSIGNMENT: ['i-lucide-chevrons-right', 'text-n-blue-11'],
    CONVERSATION_CREATION: ['i-lucide-mail-plus', 'text-n-blue-11'],
    PARTICIPATING_CONVERSATION_NEW_MESSAGE: ['i-lucide-message-square-plus', 'text-n-blue-11'],
    ASSIGNED_CONVERSATION_NEW_MESSAGE: ['i-lucide-message-square-plus', 'text-n-blue-11'],
    SLA_MISSED_FIRST_RESPONSE: ['i-lucide-heart-crack', 'text-n-ruby-11'],
    SLA_MISSED_NEXT_RESPONSE: ['i-lucide-heart-crack', 'text-n-ruby-11'],
    SLA_MISSED_RESOLUTION: ['i-lucide-heart-crack', 'text-n-ruby-11'],
    FRIEND_REQUEST: ['i-lucide-user-round-plus', 'text-n-blue-11'],
    FRIEND_REQUEST_ACCEPTED: ['i-lucide-user-round-check', 'text-n-teal-11'],
    CONVERSATION_REMINDER: ['i-lucide-alarm-clock', 'text-n-amber-11'],
    NOTE_DUE: ['i-lucide-notebook-pen', 'text-n-amber-11'],
};

const CONVERSATION_ACTOR_TYPE = 'Conversation';
const FRIENDSHIP_ACTOR_TYPE = 'Friendship';
// Mục lịch được nhắc giờ: ghi chú Yona hoặc sự kiện của lịch đã nối.
const CALENDAR_REMINDER_ACTOR_TYPES = ['Note', 'CalendarEvent'];

// Thông báo về một hội thoại mở trong khung chat; loại khác (kết bạn, ghi chú) mở trang của nó.
export const isConversationNotification = (notification: NotificationRecord) => notification.primary_actor_type === CONVERSATION_ACTOR_TYPE;

export const isNoteNotification = (notification: NotificationRecord) => CALENDAR_REMINDER_ACTOR_TYPES.includes(notification.primary_actor_type);

// Ghi chú tới hạn mở tin gốc; ghi chú tự viết, sự kiện lịch ngoài (hoặc tin gốc đã mất) mở trang Lịch ở ngày đó.
function noteTargetUrl(accountId: number, actor: NoteNotificationActor | null): string {
    if (!actor?.conversation_id) {
        const at = actor?.starts_at ?? actor?.due_at;

        return at ? `${notebookUrl(accountId)}?view=day&date=${dayKey(new Date(at))}` : notebookUrl(accountId);
    }
    const path = conversationUrl({ accountId, id: actor.conversation_id });

    return actor.message_id ? withFocusMessage(path, actor.message_id) : path;
}

// Bấm một thông báo thì tới đâu: lời mời kết bạn mở tab lời mời của trang Bạn bè,
// lời mời được chấp nhận mở danh sách bạn bè, ghi chú mở tin gốc, còn lại mở hội thoại.
export function notificationTargetUrl(accountId: number, notification: NotificationRecord): string | null {
    if (notification.primary_actor_type === FRIENDSHIP_ACTOR_TYPE) {
        return accountScopedUrl(accountId, notification.notification_type === 'friend_request' ? 'contacts?tab=pending' : 'contacts');
    }

    if (isNoteNotification(notification)) {
        return noteTargetUrl(accountId, notification.primary_actor as unknown as NoteNotificationActor | null);
    }

    const displayId = notification.primary_actor?.id;
    return displayId ? conversationUrl({ accountId, id: displayId }) : null;
}

export function sortNotifications(
    notifications: NotificationRecord[],
    sortOrder: string,
): NotificationRecord[] {
    const direction = sortOrder === INBOX_SORT_BY.OLDEST ? 1 : -1;

    return [...notifications].sort((first, second) => (first.created_at - second.created_at) * direction);
}

// Mỗi đối tượng (loại + id) chỉ giữ một thông báo, bản mới thay bản cũ.
export function mergeNotifications(
    current: NotificationRecord[],
    incoming: NotificationRecord[],
): NotificationRecord[] {
    const merged = [...current];

    incoming.forEach(notification => {
        const sameActorIndex = merged.findIndex(record =>
                record.primary_actor_type === notification.primary_actor_type &&
                record.primary_actor_id === notification.primary_actor_id,
        );
        if (sameActorIndex !== -1) merged.splice(sameActorIndex, 1);

        const sameIdIndex = merged.findIndex(record => record.id === notification.id);
        if (sameIdIndex !== -1) {
            merged[sameIdIndex] = { ...merged[sameIdIndex], ...notification };
        } else {
            merged.push(notification);
        }
    });

    return merged;
}
