import { compareAsc } from 'date-fns';

import Icon from 'dashboard/components-next/icon/Icon';
import { t } from '../../i18n';
import type { NotebookNote } from './api';
import type { CalendarEntry } from './calendarEntry';
import { DoneMark } from './DoneMark';
import { WRAPPING_TEXT } from './EntryChip';
import EntryPreview from './EntryPreview';
import NoteSourceLine from './NoteSourceLine';
import { TIME_RANGE_SEPARATOR, dayTitle, entryTime, lunarDateTitle } from './notebookCalendar';

// Khoảng giờ chỉ xuống dòng ở dấu nối; mỗi mốc giờ giữ nguyên một khối để không tràn sang cột nội dung.
function TimeRange({ time }: { time: string }) {
    const [start, end] = time.split(TIME_RANGE_SEPARATOR);

    return end === undefined ? (
        <span className="whitespace-nowrap">{start}</span>
    ) : (
        <>
            <span className="whitespace-nowrap">{start}{TIME_RANGE_SEPARATOR}</span>
            <wbr />
            <span className="whitespace-nowrap">{end}</span>
        </>
    );
}

function EntryRowContent({ entry }: { entry: CalendarEntry }) {
    const time = entryTime(entry);
    const note = entry.kind === 'note' ? entry.note : null;

    return (
        <>
            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${entry.tone.dot.className} ${entry.done ? 'opacity-40' : ''}`} style={entry.tone.dot.style} />
            <span className="w-[5.5rem] shrink-0 pt-px text-sm tabular-nums text-n-slate-11">
                {time ? <TimeRange time={time} /> : entry.due_at ? t('NOTEBOOK.ALL_DAY_SHORT') : ''}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className={`flex items-start gap-1.5 text-sm ${entry.done ? 'text-n-slate-11' : 'text-n-slate-12'}`}>
                    {entry.done ? <DoneMark className="mt-0.5" /> : null}
                    <span className={WRAPPING_TEXT}>{entry.title || t('CALENDARS.UNTITLED')}</span>
                </span>
                {note?.source ? <NoteSourceLine source={note.source} /> : null}
                {entry.kind === 'event' ? <span className={`text-xs text-n-slate-11 ${WRAPPING_TEXT}`}>{entry.calendar.name}</span> : null}
            </span>
            {note?.pinned_at ? <Icon icon="i-lucide-pin" className="mt-0.5 size-4 shrink-0 text-n-blue-11" /> : null}
        </>
    );
}

const ROW_CLASS = 'flex min-h-11 w-full items-start gap-3 rounded-lg px-2 py-2 text-start hover:bg-n-surface-hover';

// Ghi chú mở thẳng hộp sửa; sự kiện lịch ngoài hiện thẻ xem nhanh.
function EntryRow({ entry, onOpenNote }: { entry: CalendarEntry; onOpenNote: (note: NotebookNote) => void }) {
    if (entry.kind === 'note') {
        return (
            <li>
                <button type="button" className={ROW_CLASS} onClick={() => onOpenNote(entry.note)}>
                    <EntryRowContent entry={entry} />
                </button>
            </li>
        );
    }

    return (
        <li>
            <EntryPreview entry={entry} className="flex w-full">
                <button type="button" className={ROW_CLASS}>
                    <EntryRowContent entry={entry} />
                </button>
            </EntryPreview>
        </li>
    );
}

function Section({ title, entries, onOpenNote }: { title: string; entries: CalendarEntry[]; onOpenNote: (note: NotebookNote) => void }) {
    return (
        <section className="flex flex-col gap-1">
            <h2 className="m-0 px-2 text-xs font-medium text-n-slate-11">{title}</h2>
            <ul className="m-0 flex list-none flex-col p-0">
                {entries.map(entry => (
                    <EntryRow key={entry.key} entry={entry} onOpenNote={onOpenNote} />
                ))}
            </ul>
        </section>
    );
}

const dayWithLunarTitle = (day: Date) => `${dayTitle(day)} · ${lunarDateTitle(day)}`;

// Ghi chú và sự kiện của một ngày, dưới lưới tháng trên điện thoại.
function NotebookAgenda({ title, entries, onOpenNote }: { title: Date; entries: CalendarEntry[]; onOpenNote: (note: NotebookNote) => void }) {
    return (
        <div className="border-t border-n-weak px-2 py-3">
            {entries.length > 0 ? (
                <Section title={dayWithLunarTitle(title)} entries={entries} onOpenNote={onOpenNote} />
            ) : (
                <p className="m-0 px-2 py-3 text-sm text-n-slate-11">{t('NOTEBOOK.EMPTY_DAY', { day: dayWithLunarTitle(title) })}</p>
            )}
        </div>
    );
}

// Kiểu xem Danh sách: các ngày có mục trong tháng đang xem, rồi ghi chú chưa có ngày.
function NotebookList({
    byDay,
    undated,
    onOpenNote,
}: {
    byDay: Map<string, CalendarEntry[]>;
    undated: CalendarEntry[];
    onOpenNote: (note: NotebookNote) => void;
}) {
    const days = [...byDay.entries()].sort(([first], [second]) => compareAsc(new Date(first), new Date(second)));

    return (
        <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-2 pb-6 md:px-6">
                {days.map(([key, entries]) => (
                    <Section key={key} title={dayWithLunarTitle(new Date(`${key}T00:00`))} entries={entries} onOpenNote={onOpenNote} />
                ))}
                {undated.length > 0 ? <Section title={t('NOTEBOOK.UNDATED')} entries={undated} onOpenNote={onOpenNote} /> : null}
                {days.length === 0 && undated.length === 0 ? <p className="m-0 px-2 py-6 text-center text-sm text-n-slate-11">{t('NOTEBOOK.EMPTY')}</p> : null}
            </div>
        </div>
    );
}

NotebookAgenda.List = NotebookList;

export default NotebookAgenda;
