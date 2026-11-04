import type { UISettings } from 'dashboard/composables/useUISettings';

// Dải "chờ bạn trả lời" và "bạn đang đợi" đầu danh sách hội thoại: mặc định tắt, ai cần thì bật trong Cài đặt.
export const AWAITING_REPLY_STRIP_KEY = 'show_awaiting_reply_strip';
export const AWAITING_THEIR_REPLY_STRIP_KEY = 'show_awaiting_their_reply_strip';

export type ReplyStripKey = typeof AWAITING_REPLY_STRIP_KEY | typeof AWAITING_THEIR_REPLY_STRIP_KEY;

export function isReplyStripOn(uiSettings: UISettings | undefined, key: ReplyStripKey): boolean {
    return uiSettings?.[key] === true;
}
