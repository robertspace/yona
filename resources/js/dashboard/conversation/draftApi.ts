// Port từ store/modules/draftMessages.js + shared/helpers/localStorage.js.
// Bản dashboard trước giữ bản nháp trong localStorage (khóa
// `draftMessages`), KHÔNG gọi `…/conversations/{id}/draft_messages` — endpoint
// đó dành cho client khác. Bản port giữ đúng nguồn đó để hành vi trùng oracle.

import { useSyncExternalStore } from 'react';

import { REPLY_EDITOR_MODES } from 'dashboard/components/widgets/WootWriter/constants';
import { getPlainText } from 'shared/helpers/MessageFormatter';

const DRAFT_MESSAGES_STORE = 'draftMessages';

type DraftRecords = Record<string, string>;

function readStore(): DraftRecords {
    try {
        const raw = window.localStorage.getItem(DRAFT_MESSAGES_STORE);
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : null;
        return parsed && typeof parsed === 'object' ? (parsed as DraftRecords) : {};
    } catch {
        return {};
    }
}

let records: DraftRecords = readStore();
const listeners = new Set<() => void>();

function notifyListeners(): void {
    listeners.forEach(listener => listener());
}

// Tab khác soạn dở cũng hiện ở danh sách của tab này.
function onStorage(event: StorageEvent): void {
    if (event.key !== DRAFT_MESSAGES_STORE) return;
    records = readStore();
    notifyListeners();
}

function subscribeDrafts(listener: () => void): () => void {
    if (listeners.size === 0) window.addEventListener('storage', onStorage);
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener('storage', onStorage);
    };
}

function writeStore(): void {
    try {
        window.localStorage.setItem(DRAFT_MESSAGES_STORE, JSON.stringify(records));
        window.localStorage.setItem(`${DRAFT_MESSAGES_STORE}:ts`, Date.now().toString());
    } catch {
        /* quota/private mode — bỏ qua như LocalStorage.set gốc */
    }
}

// editorStateId / getDraftKey của ReplyBox.vue.
export function draftKey(conversationId: number, replyMode: string): string {
    return `draft-${conversationId}-${replyMode}`;
}

export function getDraft(key: string): string {
    return records[key] || '';
}

export function setDraft(key: string, message: string): void {
    if (!message.trim()) {
        removeDraft(key);
        return;
    }
    records = { ...records, [key]: message };
    writeStore();
    notifyListeners();
}

export function removeDraft(key: string): void {
    if (!(key in records)) return;
    const { [key]: _removed, ...rest } = records;
    records = rest;
    writeStore();
    notifyListeners();
}

// Dòng xem trước "Nháp: …" ở danh sách: chỉ nháp trả lời, ghi chú riêng không tính.
export function useReplyDraftPreview(conversationId: number): string {
    const draft = useSyncExternalStore(subscribeDrafts, () => getDraft(draftKey(conversationId, REPLY_EDITOR_MODES.REPLY)));

    return draft ? getPlainText(draft).replace(/\s+/g, ' ').trim() : '';
}
