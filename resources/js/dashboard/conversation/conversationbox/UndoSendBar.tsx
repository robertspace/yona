import { useEffect, useState } from 'react';

import NextButton from 'dashboard/components-next/button/Button';

import { t } from '../../../i18n';
import type { HeldMessage } from '../undoSend';

const TICK_MS = 200;

interface UndoSendBarProps {
    // Tin đang giữ của hội thoại đang mở, cũ trước mới sau; thanh làm việc với tin mới nhất.
    held: HeldMessage[];
    onUndo: (echoId: string) => void;
    onSendNow: (echoId: string) => void;
}

// Thanh Hoàn tác gửi trên ô soạn: đếm lùi tới lúc tin thật sự đi, kèm Hoàn tác và Gửi ngay.
export default function UndoSendBar({ held, onUndo, onSendNow }: UndoSendBarProps) {
    const [now, setNow] = useState(Date.now);
    const latest = held[held.length - 1];

    useEffect(() => {
        if (!latest) return undefined;
        const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
        return () => window.clearInterval(timer);
    }, [latest]);

    if (!latest) return null;

    // `now` còn là lúc lần trước có tin chờ cho tới nhịp đếm đầu tiên, nên chặn trên bằng thời gian giữ.
    const secondsLeft = Math.min(latest.holdSeconds, Math.max(1, Math.ceil((latest.sendsAt - now) / 1000)));
    const preview = latest.text.trim() || latest.attachments.map((attachment) => attachment.file.name).join(', ');

    return (
        <div
            data-testid="undo-send-bar"
            className="flex items-center gap-3 px-3 py-2 mb-2 rounded-lg bg-n-alpha-2"
        >
            <span
                aria-hidden="true"
                className="grid place-items-center size-7 shrink-0 rounded-full bg-n-brand/15 text-xs font-semibold tabular-nums text-n-brand"
            >
                {secondsLeft}
            </span>
            <div className="flex flex-col min-w-0" role="status" aria-live="polite">
                <span className="text-sm text-n-slate-12">
                    {held.length > 1
                        ? t('CONVERSATION.REPLYBOX.UNDO_SEND.SENDING_MANY', { count: held.length, seconds: secondsLeft })
                        : t('CONVERSATION.REPLYBOX.UNDO_SEND.SENDING_ONE', { seconds: secondsLeft })}
                </span>
                {preview ? <span className="text-xs text-n-slate-11 truncate">{preview}</span> : null}
            </div>
            <div className="flex items-center gap-1 ms-auto shrink-0">
                <NextButton
                    type="button"
                    label={t('CONVERSATION.REPLYBOX.UNDO_SEND.SEND_NOW')}
                    slate
                    ghost
                    sm
                    onClick={() => onSendNow(latest.echoId)}
                />
                <NextButton
                    type="button"
                    label={t('CONVERSATION.REPLYBOX.UNDO_SEND.UNDO')}
                    sm
                    onClick={() => onUndo(latest.echoId)}
                />
            </div>
        </div>
    );
}
