import { useState } from 'react';

import Button from 'dashboard/components-next/button/Button';
import Icon from 'dashboard/components-next/icon/Icon';
import { t } from '../../i18n';
import type { NotebookNote } from './api';

// Dải tin đã ghim ở đầu khung chat: bấm nội dung là cuộn tới tin gốc, mũi tên đổi sang ghim kế tiếp.
export default function PinnedNotesBar({
    notes,
    onJump,
    onUnpin,
}: {
    notes: NotebookNote[];
    onJump: (messageId: number) => void;
    onUnpin: (note: NotebookNote) => void;
}) {
    const [index, setIndex] = useState(0);
    if (notes.length === 0) return null;

    const current = notes[index % notes.length];
    const messageId = current.source?.message_id ?? null;

    return (
        <div className="flex items-center gap-2 border-b border-n-weak bg-n-surface-panel px-3 py-1.5">
            <button
                type="button"
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-1 text-start hover:bg-n-alpha-2 disabled:hover:bg-transparent"
                disabled={messageId === null}
                onClick={() => messageId !== null && onJump(messageId)}
            >
                <Icon icon="i-lucide-pin" className="size-4 shrink-0 text-n-blue-11" />
                <span className="flex min-w-0 flex-col">
                    <span className="text-xs font-medium text-n-blue-11">
                        {notes.length > 1 ? t('NOTEBOOK.PINNED_COUNT', { index: (index % notes.length) + 1, count: notes.length }) : t('NOTEBOOK.PINNED')}
                    </span>
                    <span className="truncate text-sm text-n-slate-12">{current.content}</span>
                </span>
            </button>
            {notes.length > 1 ? (
                <Button
                    type="button"
                    sm
                    slate
                    ghost
                    icon="i-lucide-chevron-down"
                    title={t('NOTEBOOK.NEXT_PIN')}
                    aria-label={t('NOTEBOOK.NEXT_PIN')}
                    onClick={() => setIndex(value => value + 1)}
                />
            ) : null}
            <Button
                type="button"
                sm
                slate
                ghost
                icon="i-lucide-pin-off"
                title={t('CONVERSATION.MESSAGE_ACTIONS.UNPIN')}
                aria-label={t('CONVERSATION.MESSAGE_ACTIONS.UNPIN')}
                onClick={() => onUnpin(current)}
            />
        </div>
    );
}
