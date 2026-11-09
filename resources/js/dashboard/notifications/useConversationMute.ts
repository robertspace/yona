import { useConversationNotifications } from './channelNotifications';
import { minutesFromNow } from './doNotDisturb';

export interface MutableConversation {
    id: number;
    account_id: number;
}

export const CONVERSATION_MUTE_DURATIONS = [
    { key: '1h', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_FOR_1_HOUR', minutes: 60 },
    { key: '4h', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_FOR_4_HOURS', minutes: 240 },
    { key: '8h', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_FOR_8_HOURS', minutes: 480 },
    { key: 'until-unmuted', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_UNTIL_UNMUTED', minutes: null },
] as const;

export type ConversationMuteDuration = (typeof CONVERSATION_MUTE_DURATIONS)[number];

// Một nguồn cho mọi menu hội thoại (thẻ trong danh sách, menu ⋮ của khung chat): tắt thông báo theo giờ hoặc tới khi bật lại.
export function useConversationMute(conversation: MutableConversation | null) {
    const notifications = useConversationNotifications();

    return {
        isMuted: conversation !== null && notifications.muteStateOf(conversation.account_id, conversation.id).kind === 'muted',
        muteFor: (duration: ConversationMuteDuration) =>
            conversation &&
            notifications.muteUntil(conversation.account_id, conversation.id, duration.minutes === null ? null : minutesFromNow(duration.minutes)),
        unmute: () => conversation && notifications.unmute(conversation.account_id, conversation.id),
    };
}
