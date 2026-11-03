import Icon from 'dashboard/components-next/icon/Icon';
import { ICONS } from 'dashboard/icons';
import { t } from '../../../i18n';
import { reminderTimeLabel } from '../reminders/reminderTime';
import type { Conversation } from '../types';
import FocusedListHeading from './FocusedListHeading';

function stripTitle(conversations: Conversation[]): string {
    const time = reminderTimeLabel(conversations[0].snoozed_until ?? '');
    if (conversations.length === 1) {
        return t('CHAT_LIST.REMINDERS.STRIP_ONE', { name: conversations[0].meta.sender?.name || '', time });
    }

    return t('CHAT_LIST.REMINDERS.STRIP_MANY', { count: conversations.length, time });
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
        <div className="px-3 pb-2">
            <button
                type="button"
                aria-label={t('CHAT_LIST.REMINDERS.OPEN')}
                data-reminder-strip
                className="flex items-center gap-2 w-full min-w-0 min-h-9 rounded-xl px-3 py-1.5 text-start text-n-slate-11 transition-colors bg-n-alpha-1 hover:bg-n-alpha-2 active:scale-[0.99]"
                onClick={onToggle}
            >
                <Icon icon={ICONS.remindLater} className="size-4 shrink-0 text-n-amber-11" />
                <span className="flex-1 min-w-0 text-[13px] leading-5 truncate">{stripTitle(conversations)}</span>
                <Icon icon="i-lucide-chevron-right" className="size-4 shrink-0" />
            </button>
        </div>
    );
}
