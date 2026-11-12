import ChannelIcon from 'dashboard/components-next/icon/ChannelIcon';
import Icon from 'dashboard/components-next/icon/Icon';
import type { NotebookNote } from './api';
import { TIME_RANGE_SEPARATOR, noteTime } from './notebookCalendar';
import { noteTone } from './noteTone';

// Nội dung không bao giờ bị cắt: thẻ xuống dòng và cao lên theo chữ.
export const WRAPPING_TEXT = 'min-w-0 whitespace-normal break-words [overflow-wrap:anywhere]';

// Một ghi chú trên lịch: thẻ màu đặc theo kênh.
// Thường (ô Tháng, hàng cả ngày): kênh + nội dung bên trái, giờ bên phải.
// `filled` (khối trong lưới giờ Tuần/Ngày): giờ ở dòng trên, nội dung bên dưới, vì cột có thể rất hẹp.
export default function NoteChip({ note, onOpen, filled = false }: { note: NotebookNote; onOpen: (note: NotebookNote) => void; filled?: boolean }) {
    const time = noteTime(note);
    const done = Boolean(note.completed_at);
    const marker = note.source?.inbox ? (
        <ChannelIcon inbox={note.source.inbox} className="mt-0.5 size-3 shrink-0" />
    ) : note.pinned_at ? (
        <Icon icon="i-lucide-pin" className="mt-0.5 size-3 shrink-0" />
    ) : null;
    const title = <span className={`${WRAPPING_TEXT} ${filled ? '' : 'flex-1'} ${done ? 'line-through' : ''}`}>{note.content}</span>;

    return (
        <button
            type="button"
            title={note.content}
            className={[
                'flex min-w-0 rounded-md px-1.5 text-start text-xs font-semibold leading-4 transition-[filter] hover:brightness-110',
                filled ? 'size-full flex-col gap-0.5 py-1' : 'min-h-6 flex-none items-start gap-1.5 py-1',
                noteTone(note).chip,
                done ? 'opacity-60' : '',
            ].join(' ')}
            onClick={event => {
                event.stopPropagation();
                onOpen(note);
            }}
        >
            {filled ? (
                <>
                    <span className="flex min-w-0 flex-wrap items-start gap-x-1 font-normal tabular-nums opacity-90">
                        {marker}
                        {time
                            ? time.split(TIME_RANGE_SEPARATOR).map((part, index, parts) => (
                                  <span key={part} className="whitespace-nowrap">
                                      {part}
                                      {index < parts.length - 1 ? TIME_RANGE_SEPARATOR : ''}
                                  </span>
                              ))
                            : null}
                    </span>
                    {title}
                </>
            ) : (
                <>
                    {marker}
                    {title}
                    {time ? <span className="shrink-0 font-normal tabular-nums opacity-90">{time}</span> : null}
                </>
            )}
        </button>
    );
}
