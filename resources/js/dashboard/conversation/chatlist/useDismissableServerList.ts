import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAlert } from 'dashboard/composables/useAlert';
import { useConversation } from '../ConversationContext';
import type { Conversation } from '../types';
import { usePolledConversations } from './usePolledConversations';

export interface DismissableServerList {
    conversations: Conversation[];
    dismiss: (conversationId: number) => void;
    dismissAll: (() => void) | null;
}

interface DismissableServerListSource {
    // Tắt thì không hỏi máy chủ, danh sách rỗng.
    enabled: boolean;
    fetch: (accountId: number) => Promise<Conversation[]>;
    dismiss: (accountId: number, conversationId: number) => Promise<void>;
    dismissAll?: (accountId: number) => Promise<void>;
    // Bản trong danh sách đang mở mới hơn bản lấy từ máy chủ: hết thuộc nhóm ở đó thì
    // rời ngay, không đợi lần hỏi kế tiếp.
    isStillListed: (conversation: Conversation) => boolean;
    dismissErrorMessage: string;
}

// Nhóm hội thoại do máy chủ tính (chờ bạn trả lời, bạn đang đợi họ), giữ khớp với danh
// sách realtime và bỏ khỏi nhóm tức thì, hoàn lại nếu máy chủ từ chối.
export function useDismissableServerList(source: DismissableServerListSource): DismissableServerList {
    const { accountId, conversations: listedConversations } = useConversation();
    const [dismissedIds, setDismissedIds] = useState<number[]>([]);
    const { enabled, fetch, dismiss: dismissOnServer, dismissAll: dismissAllOnServer, isStillListed, dismissErrorMessage } = source;

    const fetchForAccount = useCallback(
        (): Promise<Conversation[]> => (enabled ? fetch(accountId) : Promise.resolve([])),
        [enabled, fetch, accountId],
    );
    const listSignature = useMemo(
        () =>
            listedConversations
                .map(conversation => `${conversation.id}:${conversation.waiting_since}:${conversation.last_non_activity_message?.id}`)
                .join(','),
        [listedConversations],
    );
    const { fetched, refresh } = usePolledConversations(fetchForAccount, listSignature);

    // Bản mới từ máy chủ đã phản ánh các lần bỏ trước đó.
    useEffect(() => setDismissedIds([]), [fetched]);

    const conversations = useMemo(() => {
        const listedById = new Map(listedConversations.map(conversation => [conversation.id, conversation]));

        return fetched
            .filter(conversation => !dismissedIds.includes(conversation.id))
            .map(conversation => listedById.get(conversation.id) ?? conversation)
            .filter(isStillListed);
    }, [fetched, listedConversations, dismissedIds, isStillListed]);

    const dismiss = useCallback(
        (conversationId: number) => {
            setDismissedIds(ids => [...ids, conversationId]);
            dismissOnServer(accountId, conversationId).catch(() => {
                setDismissedIds(ids => ids.filter(id => id !== conversationId));
                useAlert(dismissErrorMessage);
            });
        },
        [accountId, dismissOnServer, dismissErrorMessage],
    );

    const dismissAllListed = useCallback(() => {
        if (!dismissAllOnServer) return;
        setDismissedIds(fetched.map(conversation => conversation.id));
        dismissAllOnServer(accountId)
            .then(refresh)
            .catch(() => {
                setDismissedIds([]);
                useAlert(dismissErrorMessage);
            });
    }, [accountId, dismissAllOnServer, dismissErrorMessage, fetched, refresh]);

    return { conversations, dismiss, dismissAll: dismissAllOnServer ? dismissAllListed : null };
}
