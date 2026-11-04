import { useMemo } from 'react';

import { ICONS } from 'dashboard/icons';
import { t } from '../../../i18n';
import { dismissAllAwaitingTheirReplies, dismissAwaitingTheirReply, fetchAwaitingTheirReplies } from '../api';
import { MESSAGE_TYPES, REPLY_EDITOR_MODES } from '../constants';
import { draftKey, getDraft, setDraft } from '../draftApi';
import { useConversation } from '../ConversationContext';
import type { Conversation } from '../types';
import type { ListCardAction } from './ConversationItem';
import { AWAITING_THEIR_REPLY_STRIP_KEY, isReplyStripOn } from './replyStrips';
import { useDismissableServerList } from './useDismissableServerList';
import type { DismissableServerList } from './useDismissableServerList';

function isStillAwaitingThem(conversation: Conversation): boolean {
    return conversation.last_non_activity_message?.message_type === MESSAGE_TYPES.OUTGOING;
}

// "Hỏi lại": mở hội thoại với lời nhắc khéo soạn sẵn, người dùng sửa rồi tự gửi.
// Nháp đang có thì giữ nguyên, không ghi đè chữ người dùng đã gõ.
function askAgain(conversation: Conversation, open: () => void): void {
    const replyDraftKey = draftKey(conversation.id, REPLY_EDITOR_MODES.REPLY);
    if (!getDraft(replyDraftKey)) setDraft(replyDraftKey, t('CHAT_LIST.AWAITING_THEIR_REPLY.ASK_AGAIN_TEXT'));
    open();
}

// Người mình đang đợi trả lời (AwaitingTheirReply phía máy chủ).
export function useAwaitingTheirReplies(): DismissableServerList & { cardActions: ListCardAction[] } {
    const { uiSettings } = useConversation();
    const list = useDismissableServerList({
        enabled: isReplyStripOn(uiSettings, AWAITING_THEIR_REPLY_STRIP_KEY),
        fetch: fetchAwaitingTheirReplies,
        dismiss: dismissAwaitingTheirReply,
        dismissAll: dismissAllAwaitingTheirReplies,
        isStillListed: isStillAwaitingThem,
        dismissErrorMessage: t('CHAT_LIST.AWAITING_THEIR_REPLY.DISMISS_ERROR'),
    });
    const { dismiss } = list;
    const cardActions = useMemo<ListCardAction[]>(
        () => [
            {
                key: 'ask-again',
                label: t('CHAT_LIST.AWAITING_THEIR_REPLY.ASK_AGAIN'),
                icon: ICONS.askAgain,
                hiddenOnActiveChat: true,
                run: askAgain,
            },
            {
                key: 'stop-waiting',
                label: t('CHAT_LIST.AWAITING_THEIR_REPLY.DISMISS'),
                icon: ICONS.stopWaiting,
                run: conversation => dismiss(conversation.id),
            },
        ],
        [dismiss],
    );

    return { ...list, cardActions };
}
