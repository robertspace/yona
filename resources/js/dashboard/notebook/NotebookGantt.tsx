import { useEffect, useRef } from 'react';
import { differenceInCalendarDays, endOfMonth, startOfDay, startOfMonth } from 'date-fns';

import { t } from '../../i18n';
import type { NotebookNote } from './api';
import { dayKey, isToday, lunarDayLabel, monthDays, noteStart, weekdayLabel } from './notebookCalendar';
import { noteTone } from './noteTone';

// Bề rộng một ngày trên trục; tháng 31 ngày ≈ 1240px, màn hẹp thì cuộn ngang.
const DAY_WIDTH_REM = 2.5;
// Cột tên việc hẹp hơn trên điện thoại để trục ngày còn đủ chỗ.
const TASK_COLUMN_WIDTH = '[--task-column:8.5rem] md:[--task-column:14rem]';
const ROW_HEIGHT_CLASS = 'h-9';

const STICKY_TASK_COLUMN = 'sticky start-0 z-10 bg-n-surface-panel';

interface GanttRow {
    note: NotebookNote;
    // Vị trí trên trục tính bằng ngày, kể từ ngày đầu tháng; đã cắt vào trong tháng đang xem.
    offset: number;
    length: number;
    isMilestone: boolean;
}

function rowsOf(notes: NotebookNote[], month: Date): GanttRow[] {
    const first = startOfMonth(month);
    const lastOffset = differenceInCalendarDays(endOfMonth(month), first);

    return notes
        .filter(note => note.due_at)
        .sort((a, b) => noteStart(a).getTime() - noteStart(b).getTime())
        .map(note => {
            const start = Math.max(0, differenceInCalendarDays(startOfDay(noteStart(note)), first));
            const end = Math.min(lastOffset, differenceInCalendarDays(startOfDay(new Date(note.due_at!)), first));

            return { note, offset: start, length: end - start + 1, isMilestone: !note.starts_at };
        })
        .filter(row => row.length > 0);
}

// Gantt của tháng: mỗi việc một hàng, trục ngang là các ngày; việc có khoảng thời gian là thanh dài,
// việc một mốc là chấm tròn ở ngày tới hạn. Bấm vào thanh hay tên việc là mở ghi chú.
export default function NotebookGantt({ month, notes, onOpenNote }: { month: Date; notes: NotebookNote[]; onOpenNote: (note: NotebookNote) => void }) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const days = monthDays(month);
    const rows = rowsOf(notes, month);
    const todayOffset = days.findIndex(isToday);
    const timelineWidth = `${days.length * DAY_WIDTH_REM}rem`;
    const columns = `var(--task-column) ${timelineWidth}`;
    const monthKey = dayKey(days[0]);

    // Tháng đang chứa hôm nay thì cuộn sao cho hôm nay nằm gần mép trái của trục.
    useEffect(() => {
        const scroller = scrollRef.current;
        const todayCell = scroller?.querySelector<HTMLElement>('[data-today]');
        if (!scroller) return;
        const dayWidth = todayCell?.offsetWidth ?? 0;
        // Ô ngày nằm trong hàng trục bắt đầu sau cột tên việc, nên offsetLeft đã là khoảng từ mép trục.
        scroller.scrollLeft = todayCell ? Math.max(0, todayCell.offsetLeft - 3 * dayWidth) : 0;
    }, [monthKey]);

    if (rows.length === 0) {
        return <p className="m-0 px-4 py-10 text-center text-sm text-n-slate-11 md:px-6">{t('NOTEBOOK.GANTT_EMPTY')}</p>;
    }

    return (
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto md:mx-6 md:mb-6 md:rounded-xl md:border md:border-n-weak md:bg-n-surface-panel">
            <div className={`relative grid w-max min-w-full ${TASK_COLUMN_WIDTH}`} style={{ gridTemplateColumns: columns }}>
                <div className={`sticky top-0 z-20 flex items-end border-b border-e border-n-weak px-3 pb-1.5 text-xs font-medium text-n-slate-11 ${STICKY_TASK_COLUMN} !z-30`}>
                    {t('NOTEBOOK.GANTT_TASK')}
                </div>
                <div className="sticky top-0 z-20 flex border-b border-n-weak bg-n-surface-panel">
                    {days.map(day => {
                        const lunar = lunarDayLabel(day);

                        return (
                            <div
                                key={dayKey(day)}
                                data-today={isToday(day) ? '' : undefined}
                                className="flex shrink-0 flex-col items-center gap-0.5 py-1.5"
                                style={{ width: `${DAY_WIDTH_REM}rem` }}
                            >
                                <span className="text-[0.6875rem] text-n-slate-11">{weekdayLabel(day)}</span>
                                <span
                                    className={`grid size-6 place-content-center rounded-full text-xs font-medium tabular-nums ${isToday(day) ? 'bg-n-brand text-white' : 'text-n-slate-12'}`}
                                >
                                    {day.getDate()}
                                </span>
                                <span className={`text-[0.625rem] leading-none tabular-nums ${lunar.isHighlighted ? 'text-n-ruby-11' : 'text-n-slate-10'}`}>{lunar.label}</span>
                            </div>
                        );
                    })}
                </div>

                {rows.map(({ note, offset, length, isMilestone }) => {
                    const tone = noteTone(note);
                    const done = Boolean(note.completed_at);

                    return (
                        <div key={note.id} className="contents">
                            <button
                                type="button"
                                className={`flex ${ROW_HEIGHT_CLASS} min-w-0 items-center gap-2 border-b border-e border-n-weak px-3 text-start text-sm hover:bg-n-surface-hover ${STICKY_TASK_COLUMN}`}
                                onClick={() => onOpenNote(note)}
                            >
                                <span aria-hidden className={`size-2 shrink-0 rounded-full ${tone.dot}`} />
                                <span className={`truncate ${done ? 'text-n-slate-10 line-through' : 'text-n-slate-12'}`}>{note.content}</span>
                            </button>
                            <div className={`relative ${ROW_HEIGHT_CLASS} border-b border-n-weak`}>
                                {isMilestone ? (
                                    <button
                                        type="button"
                                        title={note.content}
                                        aria-label={note.content}
                                        className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full p-0 ring-2 ring-n-surface-panel hover:brightness-110 ${tone.dot} ${done ? 'opacity-50' : ''}`}
                                        style={{ left: `${(offset + 0.5) * DAY_WIDTH_REM}rem` }}
                                        onClick={() => onOpenNote(note)}
                                    />
                                ) : (
                                    <button
                                        type="button"
                                        title={note.content}
                                        className={`absolute inset-y-1.5 flex min-w-0 items-center rounded-md px-2 text-xs font-medium hover:brightness-110 ${tone.chip} ${done ? 'opacity-50' : ''}`}
                                        style={{ left: `${offset * DAY_WIDTH_REM + 0.125}rem`, width: `${length * DAY_WIDTH_REM - 0.25}rem` }}
                                        onClick={() => onOpenNote(note)}
                                    >
                                        <span className={`truncate ${done ? 'line-through' : ''}`}>{note.content}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}

                {todayOffset >= 0 ? (
                    <span
                        aria-hidden
                        className="pointer-events-none absolute bottom-0 top-0 z-[5] w-0.5 bg-n-ruby-9"
                        style={{ left: `calc(var(--task-column) + ${(todayOffset + 0.5) * DAY_WIDTH_REM}rem - 1px)` }}
                    />
                ) : null}
            </div>
        </div>
    );
}
