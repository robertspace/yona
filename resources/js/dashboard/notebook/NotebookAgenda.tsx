import { compareAsc } from 'date-fns';

import Icon from 'dashboard/components-next/icon/Icon';
import { t } from '../../i18n';
import type { NotebookNote } from './api';
import { DoneMark } from './DoneMark';
import { WRAPPING_TEXT } from './NoteChip';
import NoteSourceLine from './NoteSourceLine';
import { noteTone } from './noteTone';
import { dayTitle, lunarDateTitle, noteTime } from './notebookCalendar';

function NoteRow({ note, onOpen }: { note: NotebookNote; onOpen: (note: NotebookNote) => void }) {
    const done = Boolean(note.completed_at);
    const time = noteTime(note);

    return (
        <li>
            <button type="button" className="flex min-h-11 w-full items-start gap-3 rounded-lg px-2 py-2 text-start hover:bg-n-surface-hover" onClick={() => onOpen(note)}>
                <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${noteTone(note).dot} ${done ? 'opacity-40' : ''}`} />
                <span className="w-[5.5rem] shrink-0 whitespace-nowrap pt-px text-sm tabular-nums text-n-slate-11">{time ?? (note.due_at ? t('NOTEBOOK.ALL_DAY_SHORT') : '')}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={`flex items-start gap-1.5 text-sm ${done ? 'text-n-slate-11' : 'text-n-slate-12'}`}>
                        {done ? <DoneMark className="mt-0.5" /> : null}
                        <span className={WRAPPING_TEXT}>{note.content}</span>
                    </span>
                    {note.source ? <NoteSourceLine source={note.source} /> : null}
                </span>
                {note.pinned_at ? <Icon icon="i-lucide-pin" className="mt-0.5 size-4 shrink-0 text-n-blue-11" /> : null}
            </button>
        </li>
    );
}

function Section({ title, notes, onOpenNote }: { title: string; notes: NotebookNote[]; onOpenNote: (note: NotebookNote) => void }) {
    return (
        <section className="flex flex-col gap-1">
            <h2 className="m-0 px-2 text-xs font-medium text-n-slate-11">{title}</h2>
            <ul className="m-0 flex list-none flex-col p-0">
                {notes.map(note => (
                    <NoteRow key={note.id} note={note} onOpen={onOpenNote} />
                ))}
            </ul>
        </section>
    );
}

const dayWithLunarTitle = (day: Date) => `${dayTitle(day)} · ${lunarDateTitle(day)}`;

// Ghi chú của một ngày, dưới lưới tháng trên điện thoại.
function NotebookAgenda({ title, notes, onOpenNote }: { title: Date; notes: NotebookNote[]; onOpenNote: (note: NotebookNote) => void }) {
    return (
        <div className="border-t border-n-weak px-2 py-3">
            {notes.length > 0 ? (
                <Section title={dayWithLunarTitle(title)} notes={notes} onOpenNote={onOpenNote} />
            ) : (
                <p className="m-0 px-2 py-3 text-sm text-n-slate-11">{t('NOTEBOOK.EMPTY_DAY', { day: dayWithLunarTitle(title) })}</p>
            )}
        </div>
    );
}

// Kiểu xem Danh sách: các ngày có ghi chú trong tháng đang xem, rồi ghi chú chưa có ngày.
function NotebookList({
    byDay,
    undated,
    onOpenNote,
}: {
    byDay: Map<string, NotebookNote[]>;
    undated: NotebookNote[];
    onOpenNote: (note: NotebookNote) => void;
}) {
    const days = [...byDay.entries()].sort(([first], [second]) => compareAsc(new Date(first), new Date(second)));

    return (
        <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-2 pb-6 md:px-6">
                {days.map(([key, notes]) => (
                    <Section key={key} title={dayWithLunarTitle(new Date(`${key}T00:00`))} notes={notes} onOpenNote={onOpenNote} />
                ))}
                {undated.length > 0 ? <Section title={t('NOTEBOOK.UNDATED')} notes={undated} onOpenNote={onOpenNote} /> : null}
                {days.length === 0 && undated.length === 0 ? <p className="m-0 px-2 py-6 text-center text-sm text-n-slate-11">{t('NOTEBOOK.EMPTY')}</p> : null}
            </div>
        </div>
    );
}

NotebookAgenda.List = NotebookList;

export default NotebookAgenda;
