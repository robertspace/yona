import { ICONS } from 'dashboard/icons';
import { shortTimestamp } from 'shared/helpers/timeHelper';
import { t } from '../../../i18n';
import type { Conversation } from '../types';
import FocusedListHeading from './FocusedListHeading';
import QuietListStrip from './QuietListStrip';

function stripTitle(conversations: Conversation[]): string {
    const time = shortTimestamp(Math.min(...conversations.map(conversation => conversation.last_non_activity_message?.created_at ?? 0)));
    if (conversations.length === 1) {
        return t('CHAT_LIST.AWAITING_THEIR_REPLY.STRIP_ONE', { name: conversations[0].meta.sender?.name || '', time });
    }

    return t('CHAT_LIST.AWAITING_THEIR_REPLY.STRIP_MANY', { count: conversations.length, time });
}

// Lối vào "Bạn đang đợi họ": câu hỏi mình gửi mà người kia chưa đáp. Bấm để xem riêng,
// đợi lâu nhất trước; menu thẻ có "Hỏi lại" và "Không đợi nữa".
export default function AwaitingTheirReplyStrip({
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
                icon={ICONS.awaitingTheirReply}
                heading={t('CHAT_LIST.AWAITING_THEIR_REPLY.HEADING')}
                count={conversations.length}
                hint={conversations.length ? t('CHAT_LIST.AWAITING_THEIR_REPLY.HINT') : t('CHAT_LIST.AWAITING_THEIR_REPLY.EMPTY')}
                onBack={onToggle}
            />
        );
    }

    if (!conversations.length) return null;

    return (
        <QuietListStrip
            icon={ICONS.awaitingTheirReply}
            label={stripTitle(conversations)}
            ariaLabel={t('CHAT_LIST.AWAITING_THEIR_REPLY.OPEN')}
            onClick={onToggle}
        />
    );
}
