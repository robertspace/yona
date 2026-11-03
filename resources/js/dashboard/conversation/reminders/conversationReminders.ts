import { useCallback, useMemo, useSyncExternalStore } from 'react';

import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../../i18n';
import { fetchConversationReminders } from '../api';
import { usePolledConversations } from '../chatlist/usePolledConversations';
import { STATUS_TYPE } from '../constants';
import { useConversation } from '../ConversationContext';
import type { Conversation } from '../types';
import { reminderEpoch, reminderTimeLabel } from './reminderTime';

// Hẹn hoặc bỏ hẹn ở bất kỳ đâu (thẻ, mũ khung chat) thì mục "Đã hẹn nhắc" hỏi lại máy chủ.
let changeVersion = 0;
const listeners = new Set<() => void>();

function announceRemindersChanged(): void {
    changeVersion += 1;
    listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    return () => listeners.delete(listener);
}

const readChangeVersion = () => changeVersion;

export function isReminderSet(conversation: Pick<Conversation, 'status' | 'snoozed_until'>): boolean {
    return conversation.status === STATUS_TYPE.SNOOZED && Boolean(conversation.snoozed_until);
}

export interface ReminderActions {
    remindAt: (conversationId: number, at: Date) => Promise<void>;
    cancelReminder: (conversationId: number) => Promise<void>;
}

// Hẹn nhắc = trạng thái snoozed có mốc giờ; bỏ hẹn = mở lại hội thoại.
export function useReminderActions(): ReminderActions {
    const { toggleStatus } = useConversation();

    const remindAt = useCallback(
        async (conversationId: number, at: Date) => {
            await toggleStatus({ status: STATUS_TYPE.SNOOZED, snoozedUntil: reminderEpoch(at), conversationId });
            announceRemindersChanged();
            useAlert(t('CHAT_LIST.REMINDERS.SCHEDULED', { time: reminderTimeLabel(at) }));
        },
        [toggleStatus],
    );

    const cancelReminder = useCallback(
        async (conversationId: number) => {
            await toggleStatus({ status: STATUS_TYPE.OPEN, conversationId });
            announceRemindersChanged();
            useAlert(t('CHAT_LIST.REMINDERS.CANCELLED'));
        },
        [toggleStatus],
    );

    return { remindAt, cancelReminder };
}

// Hội thoại đang hẹn nhắc của người xem, sắp tới giờ trước. Hội thoại đã quay lại
// danh sách (tới giờ, có tin mới, bị bỏ hẹn) thì rời mục này ngay.
export function useConversationReminders(): Conversation[] {
    const { accountId, conversations: listedConversations } = useConversation();
    const version = useSyncExternalStore(subscribe, readChangeVersion, readChangeVersion);

    const fetchForAccount = useCallback(() => fetchConversationReminders(accountId), [accountId]);
    const listedIds = useMemo(() => new Set(listedConversations.map(conversation => conversation.id)), [listedConversations]);
    const changeSignature = useMemo(() => `${version}|${[...listedIds].join(',')}`, [version, listedIds]);
    const { fetched } = usePolledConversations(fetchForAccount, changeSignature);

    return useMemo(() => fetched.filter(conversation => !listedIds.has(conversation.id)), [fetched, listedIds]);
}
