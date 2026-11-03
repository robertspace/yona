import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../../i18n';
import { dismissAwaitingReply, fetchAwaitingReplies } from '../api';
import { MESSAGE_TYPES } from '../constants';
import { useConversation } from '../ConversationContext';
import type { Conversation } from '../types';

const REFRESH_INTERVAL_MS = 120_000;
// Tin realtime đến dồn dập: đợi danh sách lặng một chút mới hỏi lại máy chủ.
const REFRESH_DEBOUNCE_MS = 1500;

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
    const [fetched, setFetched] = useState<Conversation[]>([]);
    const [dismissedIds, setDismissedIds] = useState<number[]>([]);
    const requestIdRef = useRef(0);

    const refresh = useCallback(() => {
        const requestId = ++requestIdRef.current;
        fetchAwaitingReplies(accountId)
            .then(payload => {
                if (requestId !== requestIdRef.current) return;
                setFetched(payload);
                setDismissedIds([]);
            })
            .catch(() => undefined);
    }, [accountId]);

    const listSignature = useMemo(
        () => listedConversations.map(conversation => `${conversation.id}:${conversation.waiting_since}`).join(','),
        [listedConversations],
    );

    useEffect(() => {
        const timer = window.setTimeout(refresh, REFRESH_DEBOUNCE_MS);

        return () => window.clearTimeout(timer);
    }, [refresh, listSignature]);

    useEffect(() => {
        const interval = window.setInterval(refresh, REFRESH_INTERVAL_MS);
        const onVisible = () => {
            if (document.visibilityState === 'visible') refresh();
        };
        document.addEventListener('visibilitychange', onVisible);

        return () => {
            window.clearInterval(interval);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [refresh]);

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
