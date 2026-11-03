import { ICONS } from 'dashboard/icons';
import { t } from '../../../i18n';
import { reminderTimeLabel } from '../reminders/reminderTime';
import type { Conversation } from '../types';
import FocusedListHeading from './FocusedListHeading';
import QuietListStrip from './QuietListStrip';

function stripLabel(conversations: Conversation[]): string {
    if (conversations.length === 1) {
        return t('CHAT_LIST.REMINDERS.STRIP_ONE', { name: conversations[0].meta.sender?.name || '' });
    }

    return t('CHAT_LIST.REMINDERS.STRIP_MANY', { count: conversations.length });
}

function stripDetail(conversations: Conversation[]): string {
    const time = reminderTimeLabel(conversations[0].snoozed_until ?? '');

    return conversations.length === 1 ? time : t('CHAT_LIST.REMINDERS.STRIP_EARLIEST', { time });
}

// Lối vào "Đã hẹn nhắc": một dòng nhẹ dưới dải chờ trả lời, vì hội thoại đã hẹn là việc
// người dùng tự gác lại, không phải việc đang chờ. Bấm để xem riêng, sắp tới giờ trước.
export default function ReminderStrip({
    conversations,
    isOpen,
    onToggle,
}: {
    conversations: Conversation[];
    isOpen: boolean;
    onToggle: () => void;
}) {
    if (isOpen) {
        return (
            <FocusedListHeading
                icon={ICONS.remindLater}
                heading={t('CHAT_LIST.REMINDERS.HEADING')}
                count={conversations.length}
                hint={conversations.length ? t('CHAT_LIST.REMINDERS.HINT') : t('CHAT_LIST.REMINDERS.EMPTY')}
                onBack={onToggle}
            />
        );
    }

    if (!conversations.length) return null;

    return (
        <QuietListStrip
            icon={ICONS.remindLater}
            label={stripLabel(conversations)}
            detail={stripDetail(conversations)}
            ariaLabel={t('CHAT_LIST.REMINDERS.OPEN')}
            onClick={onToggle}
        />
    );
}
