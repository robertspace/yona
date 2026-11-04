import { useMemo } from 'react';

import { ICONS } from 'dashboard/icons';
import { t } from '../../../i18n';
import { dismissAllAwaitingReplies, dismissAwaitingReply, fetchAwaitingReplies } from '../api';
import { MESSAGE_TYPES } from '../constants';
import type { Conversation } from '../types';
import type { ListCardAction } from './ConversationItem';
import { useDismissableServerList } from './useDismissableServerList';
import type { DismissableServerList } from './useDismissableServerList';

function isStillAwaiting(conversation: Conversation): boolean {
    if (!conversation.waiting_since) return false;

    return conversation.last_non_activity_message?.message_type !== MESSAGE_TYPES.OUTGOING;
}

// Người đang chờ mình trả lời (AwaitingReply phía máy chủ).
export function useAwaitingReplies(): DismissableServerList & { cardActions: ListCardAction[] } {
    const list = useDismissableServerList({
        fetch: fetchAwaitingReplies,
        dismiss: dismissAwaitingReply,
        dismissAll: dismissAllAwaitingReplies,
        isStillListed: isStillAwaiting,
        dismissErrorMessage: t('CHAT_LIST.AWAITING_REPLY.DISMISS_ERROR'),
    });
    const { dismiss } = list;
    const cardActions = useMemo<ListCardAction[]>(
        () => [
            {
                key: 'dismiss',
                label: t('CHAT_LIST.AWAITING_REPLY.DISMISS'),
                icon: ICONS.dismissAwaitingReply,
                run: conversation => dismiss(conversation.id),
            },
        ],
        [dismiss],
    );

    return { ...list, cardActions };
}
