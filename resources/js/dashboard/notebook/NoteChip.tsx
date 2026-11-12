import ChannelIcon from 'dashboard/components-next/icon/ChannelIcon';
import Icon from 'dashboard/components-next/icon/Icon';
import type { NotebookNote } from './api';
import { noteTime } from './notebookCalendar';
import { noteTone } from './noteTone';

// Một ghi chú trên lịch: thẻ màu đặc theo kênh, kênh + nội dung bên trái, giờ bên phải.
// `filled`: khối trong lưới giờ (Tuần/Ngày), phủ hết ô nửa giờ của nó.
export default function NoteChip({ note, onOpen, filled = false }: { note: NotebookNote; onOpen: (note: NotebookNote) => void; filled?: boolean }) {
    const time = noteTime(note);
    const done = Boolean(note.completed_at);

    return (
        <button
            type="button"
            title={note.content}
            className={[
                'flex min-w-0 items-center gap-1.5 rounded-md px-1.5 text-start text-xs font-semibold transition-[filter] hover:brightness-110',
                filled ? 'size-full items-start py-1' : 'h-6 flex-none',
                noteTone(note).chip,
                done ? 'opacity-60' : '',
            ].join(' ')}
            onClick={event => {
                event.stopPropagation();
                onOpen(note);
            }}
        >
            {note.source?.inbox ? (
                <ChannelIcon inbox={note.source.inbox} className="size-3 shrink-0" />
            ) : note.pinned_at ? (
                <Icon icon="i-lucide-pin" className="size-3 shrink-0" />
            ) : null}
            <span className={`min-w-0 flex-1 truncate ${done ? 'line-through' : ''}`}>{note.content}</span>
            {time ? <span className="shrink-0 font-normal tabular-nums opacity-80">{time}</span> : null}
        </button>
    );
}
