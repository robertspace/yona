// Phụ đề là tuỳ chọn riêng của từng người xem (không đồng bộ cả phòng): bật/tắt, ngôn ngữ, cỡ chữ.
// Nhớ trong trình duyệt để lần sau vào phòng vẫn giữ; áp cho mọi màn đang chiếu YouTube ở máy mình.

export interface CaptionTrack {
    languageCode: string;
    displayName: string;
}

export interface CaptionPreference {
    // null = tắt phụ đề.
    languageCode: string | null;
    // Cỡ chữ theo thang của YouTube: -1 nhỏ, 0 vừa, 1 lớn, 2 rất lớn.
    fontSize: number;
}

export const CAPTION_FONT_SIZES = [-1, 0, 1, 2];

const STORAGE_KEY = 'theater.captions';
const DEFAULT_PREFERENCE: CaptionPreference = { languageCode: null, fontSize: 0 };

const listeners = new Set<(preference: CaptionPreference) => void>();
let current: CaptionPreference = readStored();

function readStored(): CaptionPreference {
    try {
        const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<CaptionPreference> | null;
        if (!stored) return DEFAULT_PREFERENCE;
        return {
            languageCode: typeof stored.languageCode === 'string' ? stored.languageCode : null,
            fontSize: CAPTION_FONT_SIZES.includes(stored.fontSize as number) ? (stored.fontSize as number) : 0,
        };
    } catch {
        return DEFAULT_PREFERENCE;
    }
}

export function captionPreference(): CaptionPreference {
    return current;
}

export function setCaptionPreference(preference: CaptionPreference): void {
    current = preference;
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preference));
    } catch {
        // Trình duyệt chặn lưu: vẫn áp cho lần xem này.
    }
    listeners.forEach(listener => listener(preference));
}

export function onCaptionPreferenceChange(listener: (preference: CaptionPreference) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
