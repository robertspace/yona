import type { UISettings } from 'dashboard/composables/useUISettings';

import type { OutgoingAttachment } from './pendingMessages';

// Hoàn tác gửi: tin bấm Gửi nằm ở máy vài giây rồi mới đi, trong lúc đó bấm Hoàn
// tác là tin quay về ô soạn và phía bên kia không hề nhận được gì.

export const UNDO_SEND_UI_SETTINGS_KEY = 'undo_send_seconds';
export const UNDO_SEND_CHOICES = [0, 5, 10, 30] as const;

export function undoSendSecondsOf(uiSettings: UISettings): number {
    const seconds = Number(uiSettings[UNDO_SEND_UI_SETTINGS_KEY] ?? 0);
    return (UNDO_SEND_CHOICES as readonly number[]).includes(seconds) ? seconds : 0;
}

/** Phần ô soạn của tin đang giữ, đủ để dựng lại ô soạn khi Hoàn tác. */
export interface HeldDraft {
    text: string;
    attachments: OutgoingAttachment[];
}

export interface HeldMessage extends HeldDraft {
    echoId: string;
    conversationId: number;
    holdSeconds: number;
    sendsAt: number;
}
