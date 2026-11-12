import type { NotebookNote } from './api';

// Màu của ghi chú trên lịch theo kênh đã lưu nó: mỗi kênh đã kết nối một màu cố định (theo id kênh),
// ghi chú tự viết màu xám. Class viết đầy đủ để Tailwind sinh được.
export interface NoteTone {
    chip: string;
    dot: string;
}

const CHANNEL_TONES: readonly NoteTone[] = [
    { chip: 'bg-n-blue-3 border-n-blue-6 text-n-blue-11 hover:border-n-blue-9', dot: 'bg-n-blue-9' },
    { chip: 'bg-n-teal-3 border-n-teal-6 text-n-teal-11 hover:border-n-teal-9', dot: 'bg-n-teal-9' },
    { chip: 'bg-n-violet-3 border-n-violet-6 text-n-violet-11 hover:border-n-violet-9', dot: 'bg-n-violet-9' },
    { chip: 'bg-n-amber-3 border-n-amber-6 text-n-amber-11 hover:border-n-amber-9', dot: 'bg-n-amber-9' },
    { chip: 'bg-n-ruby-3 border-n-ruby-6 text-n-ruby-11 hover:border-n-ruby-9', dot: 'bg-n-ruby-9' },
    { chip: 'bg-n-iris-3 border-n-iris-6 text-n-iris-11 hover:border-n-iris-9', dot: 'bg-n-iris-9' },
];

const HANDWRITTEN_TONE: NoteTone = { chip: 'bg-n-slate-3 border-n-slate-6 text-n-slate-12 hover:border-n-slate-9', dot: 'bg-n-slate-9' };

export function noteTone(note: NotebookNote): NoteTone {
    const inboxId = note.source?.inbox?.id;

    return inboxId === undefined ? HANDWRITTEN_TONE : CHANNEL_TONES[inboxId % CHANNEL_TONES.length];
}
