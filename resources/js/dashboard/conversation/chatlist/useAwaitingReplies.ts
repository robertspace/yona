import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../../i18n';
import { dismissAwaitingReply, fetchAwaitingReplies } from '../api';
import { MESSAGE_TYPES } from '../constants';
import { useConversation } from '../ConversationContext';
import type { Conversation } from '../types';
import { usePolledConversations } from './usePolledConversations';

// Bản trong danh sách đang mở mới hơn bản lấy từ máy chủ: đã trả lời hoặc đã bỏ chờ
// ở đó thì rời dải ngay, không đợi lần hỏi kế tiếp.
function isStillAwaiting(conversation: Conversation): boolean {
    if (!conversation.waiting_since) return false;

    return conversation.last_non_activity_message?.message_type !== MESSAGE_TYPES.OUTGOING;
}

export interface AwaitingReplies {
    conversations: Conversation[];
    dismiss: (conversationId: number) => void;
}

// Người đang chờ mình trả lời (AwaitingReply phía máy chủ), giữ khớp với danh sách realtime.
export function useAwaitingReplies(): AwaitingReplies {
    const { accountId, conversations: listedConversations } = useConversation();
    const [dismissedIds, setDismissedIds] = useState<number[]>([]);

    const fetchForAccount = useCallback(() => fetchAwaitingReplies(accountId), [accountId]);
    const listSignature = useMemo(
        () => listedConversations.map(conversation => `${conversation.id}:${conversation.waiting_since}`).join(','),
        [listedConversations],
    );
    const { fetched } = usePolledConversations(fetchForAccount, listSignature);

    // Bản mới từ máy chủ đã phản ánh các lần bỏ chờ trước đó.
    useEffect(() => setDismissedIds([]), [fetched]);

    const conversations = useMemo(() => {
        const listedById = new Map(listedConversations.map(conversation => [conversation.id, conversation]));

        return fetched
            .filter(conversation => !dismissedIds.includes(conversation.id))
            .map(conversation => listedById.get(conversation.id) ?? conversation)
            .filter(isStillAwaiting);
    }, [fetched, listedConversations, dismissedIds]);

    const dismiss = useCallback(
        (conversationId: number) => {
            setDismissedIds(ids => [...ids, conversationId]);
            dismissAwaitingReply(accountId, conversationId).catch(() => {
                setDismissedIds(ids => ids.filter(id => id !== conversationId));
                useAlert(t('CHAT_LIST.AWAITING_REPLY.DISMISS_ERROR'));
            });
        },
        [accountId],
    );

    return { conversations, dismiss };
}
