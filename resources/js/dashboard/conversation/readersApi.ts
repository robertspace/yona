import { useCallback, useEffect, useState } from 'react';

import { getJson } from 'dashboard/helper/apiClient';
import { useRealtimeEvent } from 'dashboard/realtime/hooks';

// Người bên kia đã đọc tới đâu trong hội thoại đang mở (kênh khai `event_seen` mà
// máy chủ biết người đọc là ai). Nạp một lần khi mở, rồi cập nhật theo realtime.

export interface ConversationReader {
    key: string;
    name: string;
    avatar: string | null;
    avatar_seed: string | null;
    // Giây Unix, cùng thang với `created_at` của tin.
    seen_at: number;
}

interface ReadersResponse {
    payload?: ConversationReader[];
}

interface ReadByPayload {
    conversation_id: number;
    reader: ConversationReader;
}

// Mốc chỉ tiến: sự kiện tới trễ không kéo ảnh đã xem lùi lên tin cũ.
function withReader(readers: ConversationReader[], reader: ConversationReader): ConversationReader[] {
    const current = readers.find(item => item.key === reader.key);
    if (current && current.seen_at >= reader.seen_at) return readers;

    return [...readers.filter(item => item.key !== reader.key), reader];
}

export function useConversationReaders(accountId: number, conversationId: number, enabled: boolean): ConversationReader[] {
    const [readers, setReaders] = useState<ConversationReader[]>([]);

    useEffect(() => {
        setReaders([]);
        if (!enabled || !conversationId) return undefined;

        let cancelled = false;
        getJson<ReadersResponse>(`/api/v1/accounts/${accountId}/conversations/${conversationId}/readers`)
            .then(response => {
                if (cancelled || !Array.isArray(response?.payload)) return;
                setReaders(current => response.payload!.reduce(withReader, current));
            })
            .catch(() => undefined);

        return () => {
            cancelled = true;
        };
    }, [accountId, conversationId, enabled]);

    const onReadBy = useCallback(
        (payload: ReadByPayload) => {
            if (!enabled || payload?.conversation_id !== conversationId || !payload.reader) return;
            setReaders(current => withReader(current, payload.reader));
        },
        [conversationId, enabled],
    );
    useRealtimeEvent<ReadByPayload>('conversation.read_by', onReadBy);

    return readers;
}
