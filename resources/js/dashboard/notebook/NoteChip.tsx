import ChannelIcon from 'dashboard/components-next/icon/ChannelIcon';
import Icon from 'dashboard/components-next/icon/Icon';
import type { NotebookNote } from './api';
import { noteTime } from './notebookCalendar';

// Một ghi chú trong ô lịch: cả ngày là thanh nền brand nhạt, có giờ thì kênh + giờ + nội dung.
export default function NoteChip({ note, onOpen }: { note: NotebookNote; onOpen: (note: NotebookNote) => void }) {
    const time = noteTime(note);
    const done = Boolean(note.completed_at);

    return (
        <button
            type="button"
            title={note.content}
            className={[
                'flex h-6 min-w-0 items-center gap-1.5 rounded-md px-1.5 text-start text-xs',
                note.all_day ? 'bg-n-brand/10 text-n-blue-11 hover:bg-n-brand/20' : 'text-n-slate-12 hover:bg-n-surface-hover',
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
            {time ? <span className="shrink-0 tabular-nums text-n-slate-11">{time}</span> : null}
            <span className={`truncate ${done ? 'line-through' : ''}`}>{note.content}</span>
        </button>
    );
}
