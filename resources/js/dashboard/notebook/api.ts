import { deleteJson, getJson, patchJson, postJson } from 'dashboard/helper/apiClient';
import type { ChannelPlatform } from 'shared/constants/channelPlatform';

export interface NoteSource {
    conversation_id: number;
    message_id: number | null;
    message_at: string | null;
    name: string | null;
    inbox: { id: number; name: string; channel_type: string; platform?: ChannelPlatform | null } | null;
}

// Tên màu tự chọn, khớp Note::COLORS phía máy chủ.
export type NoteColor = 'blue' | 'orange' | 'teal' | 'pink' | 'green' | 'amber' | 'cyan' | 'ruby';

export interface NoteAttachment {
    id: number;
    filename: string;
    content_type: string | null;
    file_type: string;
    file_size: number | null;
    file_url: string;
    thumb_url: string;
}

export interface NotebookNote {
    id: number;
    content: string;
    // Có giá trị thì ghi chú là một khoảng thời gian, kết thúc ở due_at.
    starts_at: string | null;
    due_at: string | null;
    all_day: boolean;
    completed_at: string | null;
    pinned_at: string | null;
    // Rỗng thì lịch tô theo kênh của tin gốc.
    color: NoteColor | null;
    attachments: NoteAttachment[];
    source: NoteSource | null;
}

export interface NoteChanges {
    content?: string;
    starts_at?: string | null;
    due_at?: string | null;
    all_day?: boolean;
    pinned?: boolean;
    completed?: boolean;
    color?: NoteColor | null;
    // Toàn bộ tệp sau khi lưu: id tệp đã gắn hoặc tham chiếu (blob_id) của tệp vừa tải lên.
    attachments?: (number | string)[];
}

// Ghi chú lưu từ một tin: hội thoại (display id) và tin gốc để bấm về đúng chỗ.
export interface NoteOrigin {
    conversationId: number;
    messageId: number;
}

const notesUrl = (accountId: number) => `/api/v1/accounts/${accountId}/notebook/notes`;

async function listOf(url: string): Promise<NotebookNote[]> {
    return (await getJson<{ payload: NotebookNote[] }>(url)).payload;
}

export function fetchNotesBetween(accountId: number, from: Date, to: Date): Promise<NotebookNote[]> {
    const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });

    return listOf(`${notesUrl(accountId)}?${query.toString()}`);
}

export function fetchUndatedNotes(accountId: number): Promise<NotebookNote[]> {
    return listOf(`${notesUrl(accountId)}/undated`);
}

export function fetchPinnedNotes(accountId: number, conversationId: number): Promise<NotebookNote[]> {
    return listOf(`/api/v1/accounts/${accountId}/conversations/${conversationId}/pinned_notes`);
}

export function createNote(accountId: number, changes: NoteChanges & { content: string }, origin?: NoteOrigin): Promise<NotebookNote> {
    return postJson<NotebookNote>(notesUrl(accountId), {
        ...changes,
        ...(origin ? { conversation_id: origin.conversationId, message_id: origin.messageId } : {}),
    });
}

export function updateNote(accountId: number, noteId: number, changes: NoteChanges): Promise<NotebookNote> {
    return patchJson<NotebookNote>(`${notesUrl(accountId)}/${noteId}`, { ...changes });
}

export function deleteNote(accountId: number, noteId: number): Promise<void> {
    return deleteJson<void>(`${notesUrl(accountId)}/${noteId}`);
}

// Màn sổ tay, dải ghim và tab ghi chú cùng nghe một tín hiệu: ghi chú đổi ở đâu thì nơi khác nạp lại.
const NOTES_CHANGED_EVENT = 'yona:notebook-changed';

export function announceNotesChanged(): void {
    window.dispatchEvent(new Event(NOTES_CHANGED_EVENT));
}

export function onNotesChanged(listener: () => void): () => void {
    window.addEventListener(NOTES_CHANGED_EVENT, listener);

    return () => window.removeEventListener(NOTES_CHANGED_EVENT, listener);
}
