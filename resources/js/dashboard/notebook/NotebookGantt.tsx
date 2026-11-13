import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { differenceInCalendarDays, endOfMonth, startOfDay, startOfMonth } from 'date-fns';

import { t } from '../../i18n';
import { entryHeadline } from './calendarEntry';
import type { CalendarEntry } from './calendarEntry';
import { dayKey, isToday, lunarDayLabel, monthDays, entryStart, weekdayLabel } from './notebookCalendar';
import { WRAPPING_TEXT } from './EntryChip';
import { DoneMark, DoneOverlay } from './DoneMark';
import EntryPreview from './EntryPreview';

// Bề rộng một ngày trên trục; tháng 31 ngày ≈ 1240px, màn hẹp thì cuộn ngang.
const DAY_WIDTH_REM = 2.5;
// Cột tên việc hẹp hơn trên điện thoại để trục ngày còn đủ chỗ.
const TASK_COLUMN_WIDTH = '[--task-column:8.5rem] md:[--task-column:14rem]';
const ROW_HEIGHT_CLASS = 'min-h-9';

const STICKY_TASK_COLUMN = 'sticky start-0 z-10 bg-n-surface-panel';

interface GanttRow {
    entry: CalendarEntry;
    // Vị trí trên trục tính bằng ngày, kể từ ngày đầu tháng; đã cắt vào trong tháng đang xem.
    offset: number;
    length: number;
    isMilestone: boolean;
}

function rowsOf(entries: CalendarEntry[], month: Date): GanttRow[] {
    const first = startOfMonth(month);
    const lastOffset = differenceInCalendarDays(endOfMonth(month), first);

    return entries
        .filter(entry => entry.due_at)
        .sort((a, b) => entryStart(a).getTime() - entryStart(b).getTime())
        .map(entry => {
            const start = Math.max(0, differenceInCalendarDays(startOfDay(entryStart(entry)), first));
            const end = Math.min(lastOffset, differenceInCalendarDays(startOfDay(new Date(entry.due_at!)), first));

            return { entry, offset: start, length: end - start + 1, isMilestone: !entry.starts_at };
        })
        .filter(row => row.length > 0);
}

const LABEL_GAP_REM = 0.375;
// Tên nằm ngoài thanh chỉ một dòng, không dài quá mức này để không trùm hết trục ngày; đủ chữ ở thẻ xem nhanh.
const LABEL_CLAMP = 'max-w-[20rem] overflow-hidden text-ellipsis';

// Thanh hoặc chấm của một việc. Tên nằm trong thanh nếu vừa; không vừa (thanh ngắn, chấm mốc)
// thì nằm ngay bên phải, không bao giờ bị cắt.
function GanttMark({
    entry,
    offset,
    length,
    isMilestone,
}: {
    entry: CalendarEntry;
    offset: number;
    length: number;
    isMilestone: boolean;
}) {
    const { tone, done } = entry;
    const barRef = useRef<HTMLButtonElement>(null);
    const labelRef = useRef<HTMLSpanElement>(null);
    const [labelInside, setLabelInside] = useState(!isMilestone);

    useLayoutEffect(() => {
        if (isMilestone || !barRef.current || !labelRef.current) return;
        const styles = getComputedStyle(barRef.current);
        const room = barRef.current.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
        setLabelInside(labelRef.current.scrollWidth <= room);
    }, [isMilestone]);

    const barLeft = offset * DAY_WIDTH_REM + 0.125;
    const barWidth = length * DAY_WIDTH_REM - 0.25;
    const markEnd = isMilestone ? (offset + 0.5) * DAY_WIDTH_REM + 0.4375 : barLeft + barWidth;
    const headline = entryHeadline(entry);
    const label = <span className={`block whitespace-nowrap ${isMilestone || !labelInside ? LABEL_CLAMP : ''}`}>{headline}</span>;

    return (
        <>
            {isMilestone ? (
                <EntryPreview entry={entry} className="absolute top-1/2 flex size-3.5 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(offset + 0.5) * DAY_WIDTH_REM}rem` }}>
                    <button
                        type="button"
                        aria-label={entry.title}
                        className={`relative size-3.5 rounded-full p-0 ring-2 ring-n-surface-panel hover:brightness-110 ${tone.dot.className}`}
                        style={tone.dot.style}
                    />
                </EntryPreview>
            ) : (
                <EntryPreview entry={entry} className="absolute top-1/2 flex h-6 -translate-y-1/2" style={{ left: `${barLeft}rem`, width: `${barWidth}rem` }}>
                    <button
                        ref={barRef}
                        type="button"
                        aria-label={entry.title}
                        className={`relative flex size-full items-center overflow-hidden rounded-md px-2 text-xs font-semibold hover:brightness-110 ${tone.chip.className}`}
                        style={tone.chip.style}
                    >
                        {labelInside ? <span ref={labelRef}>{label}</span> : null}
                        {done ? <DoneOverlay /> : null}
                    </button>
                </EntryPreview>
            )}
            {!labelInside || isMilestone ? (
                <EntryPreview entry={entry} className="absolute top-1/2 flex -translate-y-1/2" style={{ left: `${markEnd + LABEL_GAP_REM}rem` }}>
                    <button type="button" tabIndex={-1} className="text-xs font-medium text-n-slate-12 hover:underline">
                        {label}
                    </button>
                </EntryPreview>
            ) : null}
        </>
    );
}

// Gantt của tháng: mỗi việc một hàng, trục ngang là các ngày; việc có khoảng thời gian là thanh dài,
// việc một mốc là chấm tròn ở ngày tới hạn. Bấm vào thanh hay tên việc là hiện thẻ xem nhanh.
export default function NotebookGantt({ month, entries }: { month: Date; entries: CalendarEntry[] }) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const days = monthDays(month);
    const rows = rowsOf(entries, month);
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

                {rows.map(({ entry, offset, length, isMilestone }) => {
                    const { tone, done } = entry;

                    return (
                        <div key={entry.key} className="contents">
                            <EntryPreview entry={entry} className={`flex ${ROW_HEIGHT_CLASS} min-w-0 border-b border-e border-n-weak ${STICKY_TASK_COLUMN}`}>
                                <button type="button" className="flex w-full min-w-0 items-start gap-2 px-3 py-2 text-start text-sm leading-5 hover:bg-n-surface-hover">
                                    <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${tone.dot.className}`} style={tone.dot.style} />
                                    {done ? <DoneMark className="mt-0.5" /> : null}
                                    <span title={entry.title} className={`${WRAPPING_TEXT} line-clamp-2 ${done ? 'text-n-slate-11' : 'text-n-slate-12'}`}>{entryHeadline(entry)}</span>
                                </button>
                            </EntryPreview>
                            <div className={`relative ${ROW_HEIGHT_CLASS} border-b border-n-weak`}>
                                {/* Đổi độ dài hay nội dung thì dựng lại để đo lại xem tên có vừa trong thanh không. */}
                                <GanttMark key={`${length}:${entry.title}`} entry={entry} offset={offset} length={length} isMilestone={isMilestone} />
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
