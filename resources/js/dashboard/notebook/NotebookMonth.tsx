import type { ReactNode } from 'react';
import { isSameDay } from 'date-fns';

import Icon from 'dashboard/components-next/icon/Icon';
import Popover from 'dashboard/components-next/popover/Popover';
import { t } from '../../i18n';
import type { CalendarEntry } from './calendarEntry';
import DraggableDayChip from './DraggableDayChip';
import { dayKey, dayTitle, isInMonth, isToday, lunarDayLabel, monthGrid, weekdayLabel } from './notebookCalendar';

const VISIBLE_NOTES_PER_DAY = 3;
const WIDE_SCREEN_QUERY = '(min-width: 768px)';

const isWideScreen = () => window.matchMedia(WIDE_SCREEN_QUERY).matches;

// Lịch tháng: máy tính hiện ghi chú ngay trong ô (bấm số ngày mở kiểu Ngày, bấm chỗ trống là viết ghi chú cho ngày đó);
// điện thoại chỉ hiện chấm, bấm ngày thì danh sách ngày đó hiện bên dưới lưới.
export default function NotebookMonth({
    month,
    byDay,
    selectedDay,
    onSelectDay,
    onCreateOn,
    onOpenDay,
    agenda,
}: {
    month: Date;
    byDay: Map<string, CalendarEntry[]>;
    selectedDay: Date;
    onSelectDay: (day: Date) => void;
    onCreateOn: (day: Date) => void;
    onOpenDay: (day: Date) => void;
    agenda: ReactNode;
}) {
    const days = monthGrid(month);

    return (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {/* Ô ngày cao ít nhất 7rem, chữ dài thì cao thêm (không cắt chữ); lịch cuộn dọc khi cần. */}
            <div className="grid flex-none grid-cols-7 md:mx-6 md:flex-1 md:grid-rows-[auto_repeat(6,minmax(min-content,1fr))] md:mb-6 md:rounded-xl md:border md:border-n-weak md:bg-n-surface-panel">
                {days.slice(0, 7).map(day => (
                    <span key={`label-${dayKey(day)}`} className="py-1.5 text-center text-xs font-medium text-n-slate-11 md:border-b md:border-n-weak">
                        {weekdayLabel(day)}
                    </span>
                ))}
                {days.map((day, index) => {
                    const entries = byDay.get(dayKey(day)) ?? [];
                    const hidden = entries.length - VISIBLE_NOTES_PER_DAY;
                    const selected = isSameDay(day, selectedDay);
                    const today = isToday(day);
                    const lunar = lunarDayLabel(day);

                    return (
                        <div
                            key={dayKey(day)}
                            data-day-cell
                            className={[
                                'flex min-w-0 flex-col items-center gap-0.5 md:min-h-28 md:cursor-pointer md:items-stretch md:p-1 md:hover:bg-n-surface-hover',
                                index % 7 !== 6 ? 'md:border-e md:border-n-weak' : '',
                                index < days.length - 7 ? 'md:border-b md:border-n-weak' : '',
                            ].join(' ')}
                            onClick={() => isWideScreen() && onCreateOn(day)}
                        >
                            <button
                                type="button"
                                aria-pressed={selected}
                                aria-label={t('NOTEBOOK.DAY_LABEL', { day: day.getDate(), count: entries.length })}
                                className="flex min-h-11 w-full flex-col items-center justify-center gap-1 md:min-h-0"
                                onClick={event => {
                                    event.stopPropagation();
                                    // Máy tính: bấm số ngày trong tháng là mở kiểu Ngày, ngày của tháng trước/sau thì chuyển
                                    // lịch sang tháng đó; điện thoại: chọn ngày, danh sách hiện bên dưới.
                                    if (isWideScreen() && isInMonth(day, month)) onOpenDay(day);
                                    else onSelectDay(day);
                                }}
                            >
                                <span
                                    className={[
                                        'grid size-7 place-content-center rounded-full text-xs font-medium tabular-nums',
                                        today ? 'bg-n-brand text-white' : isInMonth(day, month) ? 'text-n-slate-12' : 'text-n-slate-10',
                                        selected && !today ? 'max-md:bg-n-surface-selected max-md:text-n-blue-11' : '',
                                    ].join(' ')}
                                >
                                    {day.getDate()}
                                </span>
                                <span
                                    aria-hidden
                                    className={`text-[0.6875rem] leading-none tabular-nums ${lunar.isHighlighted ? 'text-n-ruby-11' : 'text-n-slate-10'} ${isInMonth(day, month) ? '' : 'opacity-60'}`}
                                >
                                    {lunar.label}
                                </span>
                                <span className="flex h-1.5 gap-0.5 md:hidden" aria-hidden>
                                    {entries.slice(0, VISIBLE_NOTES_PER_DAY).map(entry => (
                                        <span key={entry.key} className={`size-1.5 rounded-full ${entry.tone.dot.className} ${entry.done ? 'opacity-40' : ''}`} style={entry.tone.dot.style} />
                                    ))}
                                </span>
                            </button>
                            <div className="flex min-w-0 flex-col gap-0.5 max-md:hidden">
                                {entries.slice(0, VISIBLE_NOTES_PER_DAY).map(entry => (
                                    <DraggableDayChip key={entry.key} entry={entry} wrapsWeeks />
                                ))}
                                {hidden > 0 ? (
                                    <Popover
                                        openOn="hover"
                                        align={index % 7 >= 4 ? 'end' : 'start'}
                                        triggerClassName="flex w-full min-w-0"
                                        contentSurfaceClassName="border border-n-weak bg-n-surface-raised shadow-2xl"
                                        trigger={() => (
                                            <span className="flex min-h-[1.625rem] w-full min-w-0 items-center overflow-hidden rounded-lg bg-n-slate-9 px-2 py-1 text-start text-xs font-semibold leading-4 text-white">
                                                {t('NOTEBOOK.MORE', { count: hidden })}
                                            </span>
                                        )}
                                        content={() => (
                                            <div className="flex max-h-96 w-80 flex-col overflow-hidden">
                                                {/* Thanh đầu nền hơi khác màu thân thẻ, có icon đi kèm chữ — cùng bố cục/phong cách
                                                    thẻ sự kiện tham khảo (đầu thẻ tách biệt, icon dẫn dòng), không rập khuôn nội dung
                                                    (người tham dự/RSVP) vì ghi chú không có các trường đó. */}
                                                <div className="flex shrink-0 items-center justify-between gap-2 rounded-t-xl border-b border-n-weak bg-n-surface-panel px-4 py-2.5">
                                                    <span className="flex items-center gap-1.5 text-sm font-medium text-n-slate-12">
                                                        <Icon icon="i-lucide-calendar" className="size-3.5 text-n-slate-10" />
                                                        {dayTitle(day)}
                                                    </span>
                                                    <span className="text-xs text-n-slate-10">{t('NOTEBOOK.ENTRY_COUNT', { count: entries.length })}</span>
                                                </div>
                                                <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto p-2.5">
                                                    {entries.map(entry => (
                                                        <DraggableDayChip key={entry.key} entry={entry} wrapsWeeks />
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    />
                                ) : null}
                            </div>
                        </div>
                    );
                })}
            </div>
            <div className="md:hidden">{agenda}</div>
        </div>
    );
}
