import type { NoteColor, NotebookNote } from './api';

// Màu của ghi chú trên lịch: màu người dùng tự chọn; chưa chọn thì xoay vòng 8 tông tươi theo id ghi chú
// (mỗi ghi chú một màu riêng, dễ phân biệt trên lịch), ghi chú tự viết màu xám. Class viết đầy đủ để Tailwind sinh được.
export interface NoteTone {
    // Nền đặc; cũng là màu chấm ở lịch điện thoại, danh sách, Gantt.
    dot: string;
    // Màu chữ đọc được trên nền đó.
    text: string;
    chip: string;
}

const tone = (background: string, text: string): NoteTone => ({ dot: background, text, chip: `${background} ${text}` });

// Màu đặc, tươi (bậc 9) để lịch nổi bật; tông vàng dùng chữ tối vì nền quá sáng cho chữ trắng.
// Thứ tự là thứ tự trong bảng chọn màu và thứ tự gán màu cho kênh.
export const NOTE_TONES: Readonly<Record<NoteColor, NoteTone>> = {
    blue: tone('bg-n-blue-9', 'text-white'),
    orange: tone('bg-n-orange-9', 'text-white'),
    teal: tone('bg-n-teal-9', 'text-white'),
    pink: tone('bg-n-pink-9', 'text-white'),
    green: tone('bg-n-green-9', 'text-white'),
    amber: tone('bg-n-amber-9', 'text-n-amber-12'),
    cyan: tone('bg-n-cyan-9', 'text-white'),
    ruby: tone('bg-n-ruby-9', 'text-white'),
};

export const NOTE_COLORS = Object.keys(NOTE_TONES) as NoteColor[];

const CHANNEL_TONES: readonly NoteTone[] = Object.values(NOTE_TONES);

const HANDWRITTEN_TONE = tone('bg-n-slate-9', 'text-white');

// Màu tự động khi người dùng chưa chọn: xoay vòng theo chính ghi chú đó, ghi chú tự viết màu xám.
export function automaticTone(note: Pick<NotebookNote, 'id' | 'source'>): NoteTone {
    const inboxId = note.source?.inbox?.id;

    return inboxId === undefined ? HANDWRITTEN_TONE : CHANNEL_TONES[note.id % CHANNEL_TONES.length];
}

export function noteTone(note: Pick<NotebookNote, 'id' | 'source' | 'color'>): NoteTone {
    return note.color ? NOTE_TONES[note.color] : automaticTone(note);
}
