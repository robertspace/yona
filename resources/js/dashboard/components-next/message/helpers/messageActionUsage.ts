import type { MessageActionId } from './messageActions';

// Số lần người này dùng từng thao tác trên tin, để menu đưa thao tác hay dùng lên đầu.
// Chỉ là tiện ích theo trình duyệt: đọc/ghi lỗi (chế độ riêng tư, chặn lưu trữ) thì menu về thứ tự mặc định.
const STORAGE_KEY = 'yona.message_action_usage';

export type MessageActionUsage = Partial<Record<MessageActionId, number>>;

export function readMessageActionUsage(): MessageActionUsage {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEY);

        return stored ? (JSON.parse(stored) as MessageActionUsage) : {};
    } catch {
        return {};
    }
}

export function recordMessageActionUse(actionId: MessageActionId): void {
    try {
        const usage = readMessageActionUsage();
        usage[actionId] = (usage[actionId] ?? 0) + 1;
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(usage));
    } catch {
        // Không lưu được thì lần sau vẫn dùng thứ tự mặc định.
    }
}
