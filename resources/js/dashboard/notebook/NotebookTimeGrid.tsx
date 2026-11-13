import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { setHours, startOfDay } from 'date-fns';

import { formatInLocale } from 'shared/helpers/timeHelper';
import { t } from '../../i18n';
import type { CalendarEntry } from './calendarEntry';
import EntryChip from './EntryChip';
import DraggableDayChip from './DraggableDayChip';
import { useNotebookActions } from './NotePreview';
import useEntryDrag from './useEntryDrag';
import { isDraggable, isResizable } from './useEntryMover';
import { dayKey, isToday, lunarDayLabel, entryStart, spansDays, weekdayLabel } from './notebookCalendar';

const HOURS_IN_DAY = 24;
// Chiều cao một giờ theo px; ghi chú chỉ có mốc, không có thời lượng, nên chiếm nửa giờ.
const HOUR_HEIGHT_PX = 48;
const NOTE_SLOT_MINUTES = 30;
const SCROLL_TO_HOUR = 7;
const NOW_TICK_MS = 60_000;
// Hàng ngày và hàng cả ngày giữ chỗ thanh cuộn như lưới giờ bên dưới, để cột thẳng hàng; cuộn ngang theo lưới.
const SCROLLBAR_ALIGNED = 'overflow-hidden [scrollbar-gutter:stable]';
// Cột ngày không hẹp hơn mức này; màn hẹp thì cả lưới cuộn ngang, cột giờ đứng yên bên trái.
const MIN_DAY_COLUMN = '7rem';
// Cột giờ cố định nằm trên mọi thẻ và huy hiệu khi lưới cuộn ngang.
const STICKY_GUTTER = 'sticky start-0 z-30 bg-n-surface-panel';

const minutesOfDay = (at: Date) => at.getHours() * 60 + at.getMinutes();
const topOf = (minutes: number) => (minutes / 60) * HOUR_HEIGHT_PX;

const isWholeDay = (entry: CalendarEntry) => entry.all_day || spansDays(entry);

// Khối trong lưới giờ: từ giờ bắt đầu tới giờ kết thúc (một mốc thì nửa giờ). Đó là chiều cao tối thiểu:
// chữ dài hơn thì khối cao thêm cho đủ chữ, không cắt.
function blockOf(entry: CalendarEntry): { top: number; minHeight: number } {
    const startMinutes = minutesOfDay(entryStart(entry));
    const endMinutes = entry.starts_at ? minutesOfDay(new Date(entry.due_at!)) : startMinutes + NOTE_SLOT_MINUTES;

    return { top: topOf(startMinutes), minHeight: topOf(Math.max(endMinutes - startMinutes, NOTE_SLOT_MINUTES)) };
}

// Mục bắt đầu cùng nửa giờ đứng cạnh nhau, chia đều bề ngang cột.
function placeTimedEntries(entries: CalendarEntry[]): Array<{ entry: CalendarEntry; column: number; columns: number }> {
    const bySlot = new Map<number, CalendarEntry[]>();
    entries.forEach(entry => {
        const slot = Math.floor(minutesOfDay(entryStart(entry)) / NOTE_SLOT_MINUTES);
        bySlot.set(slot, [...(bySlot.get(slot) ?? []), entry]);
    });

    return [...bySlot.values()].flatMap(slotEntries => slotEntries.map((entry, column) => ({ entry, column, columns: slotEntries.length })));
}

const SNAP_MINUTES = 15;
const snapMinutes = (pixels: number) => Math.round(((pixels / HOUR_HEIGHT_PX) * 60) / SNAP_MINUTES) * SNAP_MINUTES;

// Khối một mục trong lưới giờ: kéo thân để dời giờ (và sang ngày khác ở kiểu Tuần), kéo mép dưới để đổi thời lượng.
function TimedEntryBlock({ entry, style, dayIndex, dayCount }: { entry: CalendarEntry; style: CSSProperties; dayIndex: number; dayCount: number }) {
    const { moveEntry } = useNotebookActions();
    const blockRef = useRef<HTMLDivElement>(null);
    const columnWidth = () => blockRef.current?.parentElement?.getBoundingClientRect().width ?? 1;
    const { delta, dragging, bodyHandlers, resizeHandlers } = useEntryDrag({
        enabled: isDraggable(entry),
        version: `${entry.starts_at}|${entry.due_at}`,
        resolve: (from, to, resize) => ({
            days: resize ? 0 : Math.min(dayCount - 1 - dayIndex, Math.max(-dayIndex, Math.round((to.x - from.x) / columnWidth()))),
            minutes: snapMinutes(to.y - from.y),
        }),
        onDrop: dropped => moveEntry(entry, dropped),
    });
    const shiftY = delta && !delta.resize ? (delta.minutes / 60) * HOUR_HEIGHT_PX : 0;
    const growY = delta?.resize ? (delta.minutes / 60) * HOUR_HEIGHT_PX : 0;

    return (
        <div
            ref={blockRef}
            className={`absolute flex py-px ps-0.5 pe-1.5 ${dragging || delta ? 'z-30 opacity-90' : 'z-[5] hover:z-20'} ${isDraggable(entry) ? 'touch-manipulation' : ''}`}
            style={{
                ...style,
                minHeight: Number(style.minHeight ?? 0) + growY,
                transform: delta && !delta.resize ? `translate(${delta.days * columnWidth()}px, ${shiftY}px)` : undefined,
            }}
            {...bodyHandlers}
        >
            <EntryChip entry={entry} filled />
            {isResizable(entry) ? (
                <span
                    aria-hidden
                    className="absolute inset-x-1 bottom-0 h-1.5 cursor-ns-resize max-md:hidden"
                    {...resizeHandlers}
                />
            ) : null}
        </div>
    );
}

function NowLine() {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), NOW_TICK_MS);

        return () => window.clearInterval(timer);
    }, []);

    return (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: topOf(minutesOfDay(now)) }}>
            <span className="-ms-1 size-2 shrink-0 rounded-full bg-n-ruby-9" />
            <span className="h-0.5 flex-1 bg-n-ruby-9" />
        </div>
    );
}

// Lưới giờ cho kiểu Tuần (7 cột) và Ngày (1 cột): hàng đầu là ngày và việc cả ngày,
// bên dưới mỗi giờ một hàng; bấm chỗ trống là viết ghi chú đúng giờ đó.
export default function NotebookTimeGrid({
    days,
    byDay,
    onOpenDay,
    onCreateAt,
}: {
    days: Date[];
    byDay: Map<string, CalendarEntry[]>;
    onOpenDay?: (day: Date) => void;
    onCreateAt: (at: Date, allDay: boolean) => void;
}) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const headerRowsRef = useRef<Array<HTMLDivElement | null>>([]);
    const columns = `3.5rem repeat(${days.length}, minmax(${MIN_DAY_COLUMN}, 1fr))`;
    const hours = Array.from({ length: HOURS_IN_DAY }, (_, hour) => hour);
    const firstDayKey = dayKey(days[0]);

    // Mở ra ở buổi sáng; màn hẹp phải cuộn ngang thì đưa ngày hôm nay vào tầm nhìn.
    useEffect(() => {
        const body = scrollRef.current;
        if (!body) return;
        body.scrollTop = SCROLL_TO_HOUR * HOUR_HEIGHT_PX;
        const todayColumn = body.querySelector<HTMLElement>('[data-today]');
        const gutterWidth = (body.firstElementChild?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0;
        body.scrollLeft = todayColumn ? todayColumn.offsetLeft - gutterWidth : 0;
    }, [firstDayKey]);

    const syncHeaderRows = () => {
        const left = scrollRef.current?.scrollLeft ?? 0;
        headerRowsRef.current.forEach(row => {
            if (row) row.scrollLeft = left;
        });
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col md:mx-6 md:mb-6 md:overflow-hidden md:rounded-xl md:border md:border-n-weak md:bg-n-surface-panel">
            <div ref={row => {
                headerRowsRef.current[0] = row;
            }} className={`grid flex-none border-b border-n-weak ${SCROLLBAR_ALIGNED}`} style={{ gridTemplateColumns: columns }}>
                <span className={STICKY_GUTTER} />
                {days.map(day => {
                    const lunar = lunarDayLabel(day);
                    const today = isToday(day);

                    const DayHeading = onOpenDay ? 'button' : 'div';

                    return (
                        <DayHeading
                            key={dayKey(day)}
                            {...(onOpenDay ? { type: 'button' as const, onClick: () => onOpenDay(day) } : {})}
                            className={`flex min-w-0 flex-col items-center gap-0.5 py-1.5 ${onOpenDay ? 'hover:bg-n-surface-hover' : ''}`}
                        >
                            <span className="text-xs font-medium text-n-slate-11">{weekdayLabel(day)}</span>
                            <span
                                className={`grid size-7 place-content-center rounded-full text-sm font-medium tabular-nums ${today ? 'bg-n-brand text-white' : 'text-n-slate-12'}`}
                            >
                                {day.getDate()}
                            </span>
                            <span className={`text-[0.6875rem] leading-none tabular-nums ${lunar.isHighlighted ? 'text-n-ruby-11' : 'text-n-slate-10'}`}>
                                {lunar.label}
                            </span>
                        </DayHeading>
                    );
                })}
            </div>

            <div ref={row => {
                headerRowsRef.current[1] = row;
            }} className={`grid flex-none border-b border-n-weak ${SCROLLBAR_ALIGNED}`} style={{ gridTemplateColumns: columns }}>
                <span className={`flex items-center justify-end pe-2 text-[0.6875rem] text-n-slate-10 ${STICKY_GUTTER}`}>{t('NOTEBOOK.ALL_DAY_SHORT')}</span>
                {days.map(day => (
                    <div
                        key={dayKey(day)}
                        data-day-cell
                        className="flex min-h-8 min-w-0 cursor-pointer flex-col gap-0.5 border-s border-n-weak p-0.5 pe-2 hover:bg-n-surface-hover"
                        onClick={() => onCreateAt(startOfDay(day), true)}
                    >
                        {(byDay.get(dayKey(day)) ?? [])
                            .filter(isWholeDay)
                            .map(entry => (
                                <DraggableDayChip key={entry.key} entry={entry} />
                            ))}
                    </div>
                ))}
            </div>

            <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto [scrollbar-gutter:stable]" onScroll={syncHeaderRows}>
                <div className="relative grid" style={{ gridTemplateColumns: columns, height: HOURS_IN_DAY * HOUR_HEIGHT_PX }}>
                    <div className={`relative ${STICKY_GUTTER}`}>
                        {hours.slice(1).map(hour => (
                            <span
                                key={hour}
                                className="absolute end-2 -translate-y-1/2 text-[0.6875rem] tabular-nums text-n-slate-10"
                                style={{ top: hour * HOUR_HEIGHT_PX }}
                            >
                                {formatInLocale(setHours(startOfDay(days[0]), hour), 'h:mm a')}
                            </span>
                        ))}
                    </div>
                    {days.map((day, dayIndex) => (
                        <div key={dayKey(day)} data-today={isToday(day) ? '' : undefined} className="relative border-s border-n-weak">
                            {hours.map(hour => (
                                <button
                                    key={hour}
                                    type="button"
                                    aria-label={t('NOTEBOOK.CREATE_AT', { time: formatInLocale(setHours(startOfDay(day), hour), 'h:mm a') })}
                                    className="block w-full border-b border-n-weak hover:bg-n-surface-hover"
                                    style={{ height: HOUR_HEIGHT_PX }}
                                    onClick={() => onCreateAt(setHours(startOfDay(day), hour), false)}
                                />
                            ))}
                            {placeTimedEntries((byDay.get(dayKey(day)) ?? []).filter(entry => !isWholeDay(entry))).map(({ entry, column, columns: count }) => (
                                <TimedEntryBlock
                                    key={entry.key}
                                    entry={entry}
                                    style={{ ...blockOf(entry), left: `${(column / count) * 100}%`, width: `${100 / count}%` }}
                                    dayIndex={dayIndex}
                                    dayCount={days.length}
                                />
                            ))}
                            {isToday(day) ? <NowLine /> : null}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
