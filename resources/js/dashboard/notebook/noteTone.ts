import type { NotebookNote } from './api';

// Màu của ghi chú trên lịch theo kênh đã lưu nó: mỗi kênh đã kết nối một màu cố định trong 8 tông tươi (theo id kênh),
// ghi chú tự viết màu xám. Class viết đầy đủ để Tailwind sinh được.
export interface NoteTone {
    chip: string;
    dot: string;
}

// Màu đặc, tươi (bậc 9) để lịch nổi bật; tông vàng dùng chữ tối vì nền quá sáng cho chữ trắng.
const CHANNEL_TONES: readonly NoteTone[] = [
    { chip: 'bg-n-blue-9 text-white', dot: 'bg-n-blue-9' },
    { chip: 'bg-n-orange-9 text-white', dot: 'bg-n-orange-9' },
    { chip: 'bg-n-teal-9 text-white', dot: 'bg-n-teal-9' },
    { chip: 'bg-n-pink-9 text-white', dot: 'bg-n-pink-9' },
    { chip: 'bg-n-green-9 text-white', dot: 'bg-n-green-9' },
    { chip: 'bg-n-amber-9 text-n-amber-12', dot: 'bg-n-amber-9' },
    { chip: 'bg-n-cyan-9 text-white', dot: 'bg-n-cyan-9' },
    { chip: 'bg-n-ruby-9 text-white', dot: 'bg-n-ruby-9' },
];

const HANDWRITTEN_TONE: NoteTone = { chip: 'bg-n-slate-9 text-white', dot: 'bg-n-slate-9' };

export function noteTone(note: NotebookNote): NoteTone {
    const inboxId = note.source?.inbox?.id;

    return inboxId === undefined ? HANDWRITTEN_TONE : CHANNEL_TONES[inboxId % CHANNEL_TONES.length];
}
