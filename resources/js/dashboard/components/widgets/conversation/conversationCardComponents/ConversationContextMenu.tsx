import { useState } from 'react';
import type { ReactNode } from 'react';

import ContextMenu from 'dashboard/components/ui/ContextMenu';
import MenuItem from 'dashboard/components/widgets/conversation/contextMenu/MenuItem';
import { t } from '../../../../../i18n';
import { ICONS } from 'dashboard/icons';
import { CONVERSATION_MUTE_DURATIONS, useConversationMute } from 'dashboard/notifications/useConversationMute';
import type { MutableConversation } from 'dashboard/notifications/useConversationMute';

export type PinMoveDirection = 'top' | 'up' | 'down';

// Mục riêng của nhóm hội thoại đang xem (chờ bạn trả lời, bạn đang đợi họ), đứng đầu menu.
export interface ListMenuItem {
    key: string;
    label: string;
    icon: string;
    onClick: () => void;
}

// Đổi chỗ trong nhóm ghim bằng menu: lối duy nhất trên màn cảm ứng (không kéo thả).
export interface PinMoveActions {
    canMoveUp: boolean;
    canMoveDown: boolean;
    onMove: (direction: PinMoveDirection) => void;
}

// Menu thao tác của một thẻ hội thoại. Một nguồn menu cho mọi cách mở: chuột phải
// lên thẻ hoặc nút "…" trên thẻ.
interface ConversationContextMenuProps {
    x: number;
    y: number;
    conversation: MutableConversation;
    hasUnreadMessages: boolean;
    isPinned: boolean;
    onMarkAsRead: () => void;
    onMarkAsUnread: () => void;
    onTogglePin: () => void;
    pinMoves?: PinMoveActions | null;
    listItems?: ListMenuItem[];
    hasReminder: boolean;
    onRemindLater: () => void;
    onCancelReminder: () => void;
    onClose: () => void;
}

export default function ConversationContextMenu({
    x,
    y,
    conversation,
    hasUnreadMessages,
    isPinned,
    onMarkAsRead,
    onMarkAsUnread,
    onTogglePin,
    pinMoves = null,
    listItems = [],
    hasReminder,
    onRemindLater,
    onCancelReminder,
    onClose,
}: ConversationContextMenuProps): ReactNode {
    const notificationMute = useConversationMute(conversation);
    const [isPickingMuteDuration, setIsPickingMuteDuration] = useState(false);

    if (isPickingMuteDuration) {
        return (
            <ContextMenu x={x} y={y} onClose={onClose}>
                <div className="p-1 rounded-md overlay-surface">
                    {CONVERSATION_MUTE_DURATIONS.map(duration => (
                        <MenuItem
                            key={duration.key}
                            label={t(duration.labelKey)}
                            icon={duration.minutes === null ? 'i-lucide-infinity' : 'i-lucide-clock'}
                            onClick={() => {
                                notificationMute.muteFor(duration);
                                onClose();
                            }}
                        />
                    ))}
                </div>
            </ContextMenu>
        );
    }

    return (
        <ContextMenu x={x} y={y} onClose={onClose}>
            <div className="p-1 rounded-md overlay-surface">
                {listItems.map(item => (
                    <MenuItem key={item.key} label={item.label} icon={item.icon} onClick={item.onClick} />
                ))}
                <MenuItem
                    label={t(hasReminder ? 'CHAT_LIST.REMINDERS.CHANGE' : 'CHAT_LIST.REMINDERS.MENU_ITEM')}
                    icon={ICONS.remindLater}
                    onClick={onRemindLater}
                />
                {hasReminder ? (
                    <MenuItem label={t('CHAT_LIST.REMINDERS.CANCEL')} icon={ICONS.cancelReminder} onClick={onCancelReminder} />
                ) : null}
                <MenuItem
                    label={t(notificationMute.isMuted ? 'CONTACT_PANEL.MUTE_NOTIFICATIONS.UNMUTE' : 'CONTACT_PANEL.MUTE_NOTIFICATIONS.MUTE')}
                    icon={notificationMute.isMuted ? 'i-lucide-bell-ring' : 'i-lucide-bell-off'}
                    onClick={() => {
                        if (!notificationMute.isMuted) return setIsPickingMuteDuration(true);
                        notificationMute.unmute();
                        onClose();
                    }}
                />
                <MenuItem
                    label={t(isPinned ? 'CONVERSATION.CARD_CONTEXT_MENU.UNPIN' : 'CONVERSATION.CARD_CONTEXT_MENU.PIN')}
                    icon={isPinned ? ICONS.unpin : ICONS.pin}
                    onClick={onTogglePin}
                />
                {pinMoves?.canMoveUp ? (
                    <>
                        <MenuItem
                            label={t('CONVERSATION.CARD_CONTEXT_MENU.MOVE_PIN_TOP')}
                            icon={ICONS.pinMoveTop}
                            onClick={() => pinMoves.onMove('top')}
                        />
                        <MenuItem
                            label={t('CONVERSATION.CARD_CONTEXT_MENU.MOVE_PIN_UP')}
                            icon={ICONS.pinMoveUp}
                            onClick={() => pinMoves.onMove('up')}
                        />
                    </>
                ) : null}
                {pinMoves?.canMoveDown ? (
                    <MenuItem
                        label={t('CONVERSATION.CARD_CONTEXT_MENU.MOVE_PIN_DOWN')}
                        icon={ICONS.pinMoveDown}
                        onClick={() => pinMoves.onMove('down')}
                    />
                ) : null}
                {hasUnreadMessages ? (
                    <MenuItem
                        label={t('CONVERSATION.CARD_CONTEXT_MENU.MARK_AS_READ')}
                        icon={ICONS.markRead}
                        onClick={onMarkAsRead}
                    />
                ) : (
                    <MenuItem
                        label={t('CONVERSATION.CARD_CONTEXT_MENU.MARK_AS_UNREAD')}
                        icon={ICONS.markUnread}
                        onClick={onMarkAsUnread}
                    />
                )}
            </div>
        </ContextMenu>
    );
}
