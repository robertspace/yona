import { useEffect } from 'react';
import { usePage } from '@inertiajs/react';

import { useRealtimeEvent } from 'dashboard/realtime/hooks';
import type { DashboardPageProps } from 'dashboard/types';
import { doNotDisturbStateAt, useDoNotDisturb } from 'dashboard/notifications/doNotDisturb';
import { channelAllowsAlertSound, channelMuteStateAt, conversationNotificationKey, useChannelNotifications, useConversationNotifications } from 'dashboard/notifications/channelNotifications';
import { listenForFirstInteraction, playAlertTone } from './alertPlayer';
import { createAlertTabLock } from './alertTabLock';
import { agentAlertPreferenceOf } from './preference';
import { isAlertableMessage, shouldPlayAlert, type AlertableMessage } from './shouldPlayAlert';

type MessageCreatedPayload = AlertableMessage & { id: number; inbox_id?: number; account_id?: number; conversation_id?: number };

// Một khoá cho cả vòng đời tab: Dashboard dựng lại mỗi lần chuyển trang Inertia.
const tabLock = createAlertTabLock();

const isThisTabActive = () => document.visibilityState === 'visible' && document.hasFocus();

/** Kêu âm báo khi khách nhắn tới, theo tuỳ chọn của nhân viên ở Hồ sơ → Tuỳ chọn thông báo. */
export default function NewMessageAlert() {
    const { auth } = usePage<DashboardPageProps>().props;
    const currentUserId = auth.user?.id;
    const preference = agentAlertPreferenceOf(auth.user?.ui_settings);
    const { settings: doNotDisturb } = useDoNotDisturb();
    const { settings: channelNotifications } = useChannelNotifications();
    const conversationNotifications = useConversationNotifications();

    useEffect(() => {
        listenForFirstInteraction();
    }, []);

    useRealtimeEvent<MessageCreatedPayload>('message.created', async message => {
        if (currentUserId === undefined || !isAlertableMessage(message, preference, currentUserId)) return;
        if (doNotDisturbStateAt(doNotDisturb, new Date()).kind !== 'off') return;
        if (message.inbox_id !== undefined && !channelAllowsAlertSound(channelNotifications, message.inbox_id, new Date())) return;
        if (message.account_id !== undefined && message.conversation_id !== undefined) {
            const setting = conversationNotifications.settings[conversationNotificationKey(message.account_id, message.conversation_id)];
            if (channelMuteStateAt(setting, new Date()).kind !== 'off') return;
        }
        if (!(await tabLock.claim(`message:${message.id}`, isThisTabActive()))) return;

        const now = Date.now();
        const shouldPlay = shouldPlayAlert({
            message,
            preference,
            currentUserId,
            isTabActive: isThisTabActive(),
            lastPlayedAt: tabLock.lastPlayedAt(),
            now,
        });
        if (!shouldPlay) return;

        tabLock.markPlayed(now);
        playAlertTone(preference.tone);
    });

    return null;
}
