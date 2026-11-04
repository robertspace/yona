import { ICONS } from 'dashboard/icons';
import { shortTimestamp } from 'shared/helpers/timeHelper';
import { t } from '../../../i18n';
import type { Conversation } from '../types';
import FocusedListHeading from './FocusedListHeading';
import QuietListStrip from './QuietListStrip';

function stripLabel(conversations: Conversation[]): string {
    if (conversations.length === 1) {
        return t('CHAT_LIST.AWAITING_THEIR_REPLY.STRIP_ONE', { name: conversations[0].meta.sender?.name || '' });
    }

    return t('CHAT_LIST.AWAITING_THEIR_REPLY.STRIP_MANY', { count: conversations.length });
}

function longestWait(conversations: Conversation[]): string {
    return shortTimestamp(Math.min(...conversations.map(conversation => conversation.last_non_activity_message?.created_at ?? 0)));
}

// Lối vào "Bạn đang đợi họ": câu hỏi mình gửi mà người kia chưa đáp. Bấm để xem riêng,
// đợi lâu nhất trước; menu thẻ có "Hỏi lại" và "Không đợi nữa".
export default function AwaitingTheirReplyStrip({
    conversations,
    isOpen,
    onToggle,
    onDismissAll,
}: {
    conversations: Conversation[];
    isOpen: boolean;
    onToggle: () => void;
    onDismissAll: (() => void) | null;
}) {
    if (isOpen) {
        return (
            <FocusedListHeading
                icon={ICONS.awaitingTheirReply}
                heading={t('CHAT_LIST.AWAITING_THEIR_REPLY.HEADING')}
                count={conversations.length}
                hint={conversations.length ? t('CHAT_LIST.AWAITING_THEIR_REPLY.HINT') : t('CHAT_LIST.AWAITING_THEIR_REPLY.EMPTY')}
                onBack={onToggle}
                action={onDismissAll ? { label: t('CHAT_LIST.AWAITING_THEIR_REPLY.DISMISS_ALL'), run: onDismissAll } : null}
            />
        );
    }

    if (!conversations.length) return null;

    return (
        <QuietListStrip
            icon={ICONS.awaitingTheirReply}
            label={stripLabel(conversations)}
            detail={longestWait(conversations)}
            ariaLabel={t('CHAT_LIST.AWAITING_THEIR_REPLY.OPEN')}
            onClick={onToggle}
        />
    );
}
