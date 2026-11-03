import { useCallback, useEffect, useRef, useState } from 'react';

import type { Conversation } from '../types';

const REFRESH_INTERVAL_MS = 120_000;
// Tin realtime đến dồn dập: đợi danh sách lặng một chút mới hỏi lại máy chủ.
const REFRESH_DEBOUNCE_MS = 1500;

// Danh sách hội thoại phụ do máy chủ tính (chờ trả lời, đã hẹn nhắc): hỏi lại khi
// `changeSignature` đổi, định kỳ, và khi quay lại tab.
export function usePolledConversations(
    fetchConversations: () => Promise<Conversation[]>,
    changeSignature: string,
): { fetched: Conversation[]; refresh: () => void } {
    const [fetched, setFetched] = useState<Conversation[]>([]);
    const requestIdRef = useRef(0);

    const refresh = useCallback(() => {
        const requestId = ++requestIdRef.current;
        fetchConversations()
            .then(payload => {
                if (requestId === requestIdRef.current) setFetched(payload);
            })
            .catch(() => undefined);
    }, [fetchConversations]);

    useEffect(() => {
        const timer = window.setTimeout(refresh, REFRESH_DEBOUNCE_MS);

        return () => window.clearTimeout(timer);
    }, [refresh, changeSignature]);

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

    return { fetched, refresh };
}
