import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAlert } from 'dashboard/composables/useAlert';
import { reminderTimeLabel } from 'dashboard/conversation/reminders/reminderTime';
import { t } from '../../i18n';
import { announceNotesChanged, createNote, fetchPinnedNotes, onNotesChanged, updateNote } from './api';
import type { NotebookNote, NoteChanges } from './api';
import { dueFromText } from './dueFromText';
import { dayTitle } from './notebookCalendar';

interface NotebookMessage {
    id: number;
    content?: string | null;
    // Giây Unix; "mai", "thứ 6" trong tin tính từ lúc tin được gửi, không phải lúc bấm lưu.
    created_at?: number;
}

const EXCERPT_LENGTH = 500;

// Ghi chú lưu từ tin mang nguyên chữ của tin; hẹn đọc từ chính câu chữ đó nếu có.
function noteFromMessage(message: NotebookMessage, extra: NoteChanges = {}): NoteChanges & { content: string } {
    const text = (message.content ?? '').trim();
    const sentAt = message.created_at ? new Date(message.created_at * 1000) : new Date();
    const due = text ? dueFromText(text, sentAt) : null;

    return {
        content: text.slice(0, EXCERPT_LENGTH) || t('NOTEBOOK.ATTACHMENT_EXCERPT'),
        due_at: due ? due.at.toISOString() : null,
        all_day: due?.allDay ?? false,
        ...extra,
    };
}

const dueLabel = (note: NotebookNote) => {
    if (!note.due_at) return null;

    return note.all_day ? dayTitle(new Date(note.due_at)) : reminderTimeLabel(note.due_at);
};

// Lưu và ghim tin trong một hội thoại, một chạm: lưu xong báo kèm hẹn đã đọc được và nút Sửa.
// Ghim tin = ghi chú ghim của tin đó; bỏ ghim giữ ghi chú trong sổ tay, chỉ gỡ khỏi đầu hội thoại.
export function useMessageNotebook(accountId: number, conversationId: number, onEdit: (note: NotebookNote) => void) {
    const [pinnedNotes, setPinnedNotes] = useState<NotebookNote[]>([]);

    const reload = useCallback(() => {
        fetchPinnedNotes(accountId, conversationId)
            .then(setPinnedNotes)
            .catch(() => setPinnedNotes([]));
    }, [accountId, conversationId]);

    useEffect(() => {
        setPinnedNotes([]);
        reload();

        return onNotesChanged(reload);
    }, [reload]);

    const pinnedMessageIds = useMemo(
        () => new Set(pinnedNotes.flatMap(note => (note.source?.message_id ? [note.source.message_id] : []))),
        [pinnedNotes],
    );

    const capture = useCallback(
        async (message: NotebookMessage, extra?: NoteChanges) => {
            const note = await createNote(accountId, noteFromMessage(message, extra), { conversationId, messageId: message.id });
            announceNotesChanged();

            return note;
        },
        [accountId, conversationId],
    );

    const saveMessage = useCallback(
        async (message: NotebookMessage) => {
            try {
                const note = await capture(message);
                const due = dueLabel(note);
                useAlert(due ? t('NOTEBOOK.SAVED_WITH_DUE', { due }) : t('NOTEBOOK.SAVED'), {
                    message: t('NOTEBOOK.EDIT'),
                    onClick: () => onEdit(note),
                });
            } catch {
                useAlert(t('NOTEBOOK.SAVE_FAILED'));
            }
        },
        [capture, onEdit],
    );

    const unpin = useCallback(
        async (note: NotebookNote) => {
            await updateNote(accountId, note.id, { pinned: false });
            announceNotesChanged();
            useAlert(t('CONVERSATION.MESSAGE_ACTIONS.UNPINNED'));
        },
        [accountId],
    );

    const togglePin = useCallback(
        async (message: NotebookMessage) => {
            try {
                const pinnedNote = pinnedNotes.find(note => note.source?.message_id === message.id);
                if (pinnedNote) {
                    await unpin(pinnedNote);
                    return;
                }
                await capture(message, { pinned: true, due_at: null, all_day: false });
                useAlert(t('CONVERSATION.MESSAGE_ACTIONS.PINNED'));
            } catch {
                useAlert(t('CONVERSATION.MESSAGE_ACTIONS.PIN_FAILED'));
            }
        },
        [capture, pinnedNotes, unpin],
    );

    return { pinnedNotes, pinnedMessageIds, saveMessage, togglePin, unpin };
}
