import { alertToneUrl, type AlertTone } from 'shared/alertSound/alertTones';

// Trình duyệt chặn phát âm khi trang chưa có tương tác nào: chỉ phát tự động sau
// cú bấm/phím đầu tiên của người dùng; trước đó tin tới thì im lặng (không lỗi đỏ).
const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchstart'] as const;

// Âm báo phát qua Web Audio chứ không qua thẻ <audio>: iOS coi thẻ <audio> là trình
// phát nhạc và treo khung "đang phát" của Yona trên màn hình khoá sau mỗi tiếng báo.
let audioContext: AudioContext | null = null;
let hasUserInteracted = false;
const bufferByTone = new Map<AlertTone, Promise<AudioBuffer | null>>();

function contextOrNull(): AudioContext | null {
    if (audioContext) return audioContext;
    const AudioContextClass = typeof window === 'undefined' ? undefined : window.AudioContext;
    if (!AudioContextClass) return null;
    audioContext = new AudioContextClass();

    return audioContext;
}

function bufferFor(context: AudioContext, tone: AlertTone): Promise<AudioBuffer | null> {
    let buffer = bufferByTone.get(tone);
    if (!buffer) {
        buffer = fetch(alertToneUrl(tone))
            .then(response => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
            .then(bytes => context.decodeAudioData(bytes))
            .catch(() => {
                bufferByTone.delete(tone);
                return null;
            });
        bufferByTone.set(tone, buffer);
    }

    return buffer;
}

async function playNow(tone: AlertTone): Promise<void> {
    const context = contextOrNull();
    if (!context) return;

    await context.resume().catch(() => undefined);
    const buffer = await bufferFor(context, tone);
    if (!buffer) return;

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start();
}

// Mở khoá ngay trong cú chạm: iOS chỉ cho AudioContext chạy khi được tạo/resume trong sự kiện của người dùng.
function unlockAudio(): void {
    hasUserInteracted = true;
    void contextOrNull()?.resume().catch(() => undefined);
}

export function listenForFirstInteraction(): void {
    if (hasUserInteracted || typeof document === 'undefined') return;

    const unlock = () => {
        unlockAudio();
        UNLOCK_EVENTS.forEach(eventName => document.removeEventListener(eventName, unlock, true));
    };
    UNLOCK_EVENTS.forEach(eventName => document.addEventListener(eventName, unlock, true));
}

/** Âm báo tin mới — bỏ qua nếu người dùng chưa tương tác với trang lần nào. */
export function playAlertTone(tone: AlertTone): void {
    if (hasUserInteracted) void playNow(tone);
}

/** Nút "Nghe thử": chính cú bấm là tương tác nên phát được ngay. */
export function previewAlertTone(tone: AlertTone): void {
    unlockAudio();
    void playNow(tone);
}
