import { useCallback, useEffect, useRef, useState } from 'react';

import NextButton from 'dashboard/components-next/button/Button';
import DropdownMenu from 'dashboard/components-next/dropdown-menu/DropdownMenu';
import EmailTranscriptModal from 'dashboard/components/EmailTranscriptModal';
import { useAlert } from 'dashboard/composables/useAlert';
import {
    CMD_MUTE_CONVERSATION,
    CMD_SEND_TRANSCRIPT,
    CMD_UNMUTE_CONVERSATION,
} from 'dashboard/helper/commandbar/events';
import { emitter } from 'shared/helpers/emitter';
import { t } from '../../../i18n';
import { useConversation } from '../ConversationContext';
import { ICONS } from 'dashboard/icons';
import { useConversationNotifications } from 'dashboard/notifications/channelNotifications';
import { minutesFromNow } from 'dashboard/notifications/doNotDisturb';
import { isReminderSet } from '../reminders/conversationReminders';
import RemindLaterDialog from '../reminders/RemindLaterDialog';
import ChatWallpaperDialog from '../wallpaper/ChatWallpaperDialog';
import ResolveAction from './ResolveAction';

const NOTIFICATION_MUTE_DURATIONS = [
    { action: 'mute_notifications_1h', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_FOR_1_HOUR', minutes: 60 },
    { action: 'mute_notifications_4h', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_FOR_4_HOURS', minutes: 240 },
    { action: 'mute_notifications_8h', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_FOR_8_HOURS', minutes: 480 },
    { action: 'mute_notifications_forever', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_UNTIL_UNMUTED', minutes: null },
] as const;

// Port từ widgets/conversation/MoreActions.vue: ResolveAction + menu ⋮ (mute/unmute
// theo currentChat.muted, send transcript) + EmailTranscriptModal; cùng nhận lệnh
// từ command bar qua emitter. Điện thoại đặt ResolveAction ở dải riêng dưới mũ nên
// tắt `showResolveAction` để phím tắt và lệnh trạng thái không đăng ký hai lần.
interface MoreActionsProps {
    isCompact?: boolean;
    showResolveAction?: boolean;
    triggerClassName?: string;
    // Điện thoại: tìm trong hội thoại nằm trong menu này để mũ khung chat còn chỗ cho tên người.
    onSearch?: () => void;
}

export default function MoreActions({ isCompact = false, showResolveAction = true, triggerClassName = '', onSearch }: MoreActionsProps = {}) {
    const { selectedConversation, accountId, muteConversation, unmuteConversation } = useConversation();
    const [showEmailActionsModal, setShowEmailActionsModal] = useState(false);
    const [showActionsDropdown, setShowActionsDropdown] = useState(false);
    const [showWallpaperDialog, setShowWallpaperDialog] = useState(false);
    const [showRemindLaterDialog, setShowRemindLaterDialog] = useState(false);
    const [isPickingMuteDuration, setIsPickingMuteDuration] = useState(false);
    const conversationNotifications = useConversationNotifications();
    const actionsRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!showActionsDropdown) return undefined;
        const handleClickAway = (event: globalThis.MouseEvent) => {
            if (!actionsRef.current?.contains(event.target as Node)) {
                setShowActionsDropdown(false);
                setIsPickingMuteDuration(false);
            }
        };
        document.addEventListener('mousedown', handleClickAway);
        return () => document.removeEventListener('mousedown', handleClickAway);
    }, [showActionsDropdown]);

    const mute = useCallback(() => {
        void muteConversation();
        useAlert(t('CONTACT_PANEL.MUTED_SUCCESS'));
    }, [muteConversation]);

    const unmute = useCallback(() => {
        void unmuteConversation();
        useAlert(t('CONTACT_PANEL.UNMUTED_SUCCESS'));
    }, [unmuteConversation]);

    const toggleEmailModal = useCallback(() => setShowEmailActionsModal(open => !open), []);

    useEffect(() => {
        emitter.on(CMD_MUTE_CONVERSATION, mute);
        emitter.on(CMD_UNMUTE_CONVERSATION, unmute);
        emitter.on(CMD_SEND_TRANSCRIPT, toggleEmailModal);
        return () => {
            emitter.off(CMD_MUTE_CONVERSATION, mute);
            emitter.off(CMD_UNMUTE_CONVERSATION, unmute);
            emitter.off(CMD_SEND_TRANSCRIPT, toggleEmailModal);
        };
    }, [mute, unmute, toggleEmailModal]);

    if (!selectedConversation) return null;

    const notificationMuteState = conversationNotifications.muteStateOf(selectedConversation.account_id, selectedConversation.id);
    const isNotificationMuted = notificationMuteState.kind === 'muted';

    const muteDurationMenuItems = NOTIFICATION_MUTE_DURATIONS.map(duration => ({
        icon: duration.minutes === null ? 'i-lucide-infinity' : 'i-lucide-clock',
        label: t(duration.labelKey),
        action: duration.action,
        value: duration.action,
    }));

    const actionMenuItems = [
        ...(onSearch
            ? [{ icon: 'i-lucide-search', label: t('CONVERSATION.SEARCH_IN_CONVERSATION.OPEN'), action: 'search', value: 'search' }]
            : []),
        {
            icon: ICONS.remindLater,
            label: t(isReminderSet(selectedConversation) ? 'CHAT_LIST.REMINDERS.CHANGE' : 'CHAT_LIST.REMINDERS.MENU_ITEM'),
            action: 'remind_later',
            value: 'remind_later',
        },
        isNotificationMuted
            ? {
                  icon: 'i-lucide-bell-ring',
                  label: t('CONTACT_PANEL.MUTE_NOTIFICATIONS.UNMUTE'),
                  action: 'unmute_notifications',
                  value: 'unmute_notifications',
              }
            : { icon: 'i-lucide-bell-off', label: t('CONTACT_PANEL.MUTE_NOTIFICATIONS.MUTE'), action: 'mute_notifications', value: 'mute_notifications' },
        !selectedConversation.muted
            ? { icon: 'i-lucide-volume-off', label: t('CONTACT_PANEL.MUTE_CONTACT'), action: 'mute', value: 'mute' }
            : { icon: 'i-lucide-volume-1', label: t('CONTACT_PANEL.UNMUTE_CONTACT'), action: 'unmute', value: 'unmute' },
        { icon: 'i-lucide-image', label: t('CHAT_WALLPAPER.MENU_ITEM'), action: 'wallpaper', value: 'wallpaper' },
        {
            icon: 'i-lucide-share',
            label: t('CONTACT_PANEL.SEND_TRANSCRIPT'),
            action: 'send_transcript',
            value: 'send_transcript',
        },
    ];

    const handleActionClick = ({ action }: { action: string }) => {
        if (action === 'mute_notifications') {
            setIsPickingMuteDuration(true);
            return;
        }
        setShowActionsDropdown(false);
        setIsPickingMuteDuration(false);
        const muteDuration = NOTIFICATION_MUTE_DURATIONS.find(duration => duration.action === action);
        if (muteDuration) {
            conversationNotifications.muteUntil(
                selectedConversation.account_id,
                selectedConversation.id,
                muteDuration.minutes === null ? null : minutesFromNow(muteDuration.minutes),
            );
        } else if (action === 'unmute_notifications') {
            conversationNotifications.unmute(selectedConversation.account_id, selectedConversation.id);
        } else if (action === 'search') {
            onSearch?.();
        } else if (action === 'mute') {
            mute();
        } else if (action === 'unmute') {
            unmute();
        } else if (action === 'remind_later') {
            setShowRemindLaterDialog(true);
        } else if (action === 'wallpaper') {
            setShowWallpaperDialog(true);
        } else if (action === 'send_transcript') {
            toggleEmailModal();
        }
    };

    return (
        <div className={`relative flex items-center actions--container ${isCompact ? 'gap-1' : 'gap-2'}`}>
            {showResolveAction ? <ResolveAction isCompact={isCompact} /> : null}
            <div ref={actionsRef} className="relative flex items-center group">
                <NextButton
                    title={t('CONVERSATION.HEADER.MORE_ACTIONS')}
                    sm
                    ghost
                    slate
                    icon="i-lucide-ellipsis-vertical"
                    className={`rounded-md group-hover:bg-n-alpha-2 ${triggerClassName}`}
                    onClick={() => {
                        setShowActionsDropdown(open => !open);
                        setIsPickingMuteDuration(false);
                    }}
                />
                {showActionsDropdown ? (
                    <DropdownMenu
                        menuItems={isPickingMuteDuration ? muteDurationMenuItems : actionMenuItems}
                        className="mt-1 ltr:right-0 rtl:left-0 top-full"
                        onAction={handleActionClick}
                    />
                ) : null}
            </div>
            {showWallpaperDialog ? (
                <ChatWallpaperDialog conversationId={selectedConversation.id} onClose={() => setShowWallpaperDialog(false)} />
            ) : null}
            {showRemindLaterDialog ? (
                <RemindLaterDialog conversation={selectedConversation} onClose={() => setShowRemindLaterDialog(false)} />
            ) : null}
            {showEmailActionsModal ? (
                <EmailTranscriptModal
                    show={showEmailActionsModal}
                    currentChat={selectedConversation}
                    accountId={accountId}
                    onCancel={toggleEmailModal}
                />
            ) : null}
        </div>
    );
}
