import type { NotebookNote } from './api';

// Màu của ghi chú trên lịch theo kênh đã lưu nó: mỗi kênh đã kết nối một màu cố định trong 8 tông tươi (theo id kênh),
// ghi chú tự viết màu xám. Class viết đầy đủ để Tailwind sinh được.
export interface NoteTone {
    // Nền đặc; cũng là màu chấm ở lịch điện thoại, danh sách, Gantt.
    dot: string;
    // Màu chữ đọc được trên nền đó.
    text: string;
    chip: string;
}

const tone = (background: string, text: string): NoteTone => ({ dot: background, text, chip: `${background} ${text}` });

// Màu đặc, tươi (bậc 9) để lịch nổi bật; tông vàng dùng chữ tối vì nền quá sáng cho chữ trắng.
const CHANNEL_TONES: readonly NoteTone[] = [
    tone('bg-n-blue-9', 'text-white'),
    tone('bg-n-orange-9', 'text-white'),
    tone('bg-n-teal-9', 'text-white'),
    tone('bg-n-pink-9', 'text-white'),
    tone('bg-n-green-9', 'text-white'),
    tone('bg-n-amber-9', 'text-n-amber-12'),
    tone('bg-n-cyan-9', 'text-white'),
    tone('bg-n-ruby-9', 'text-white'),
];

const HANDWRITTEN_TONE = tone('bg-n-slate-9', 'text-white');

export function noteTone(note: NotebookNote): NoteTone {
    const inboxId = note.source?.inbox?.id;

    return inboxId === undefined ? HANDWRITTEN_TONE : CHANNEL_TONES[inboxId % CHANNEL_TONES.length];
}
