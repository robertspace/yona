import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import { isSameDay } from 'date-fns';

import Dialog from 'dashboard/components-next/dialog/Dialog';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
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
    const [detailDay, setDetailDay] = useState<Date | null>(null);
    const detailDialogRef = useRef<DialogHandle>(null);
    const detailEntries = detailDay ? (byDay.get(dayKey(detailDay)) ?? []) : [];
    const openDetail = (day: Date) => {
        setDetailDay(day);
        detailDialogRef.current?.open();
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {/* Mọi ô ngày cao bằng nhau tuyệt đối (6 hàng x 10rem, "6" khớp WEEKS_IN_GRID), hàng tiêu đề
                cao tự nhiên. Ép vuông theo cạnh ô (aspect-square) từng làm ô hẹp hơn cột thật trên màn
                rộng — cột lưới luôn giãn hết bề ngang, ép vuông cố định chiều cao thì làm lệch khỏi cột. */}
            <div className="grid flex-none grid-cols-7 md:mx-6 md:mb-6 md:grid-rows-[auto_repeat(6,10rem)] md:rounded-xl md:border md:border-n-weak md:bg-n-surface-panel">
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
                        // Ô ngoài CHỈ lo kích thước (vuông, cao tối đa) và không bao giờ đổi — ghi chú tràn ô thì ẩn
                        // bớt, bấm "+N" mở hộp thoại riêng (Dialog) xem đủ danh sách, không còn phụ thuộc vị trí ô.
                        <div
                            key={dayKey(day)}
                            data-day-cell
                            className={[
                                'flex min-w-0 flex-col items-center gap-0.5 md:cursor-pointer md:items-stretch md:hover:bg-n-surface-hover',
                                index % 7 !== 6 ? 'md:border-e md:border-n-weak' : '',
                                index < days.length - 7 ? 'md:border-b md:border-n-weak' : '',
                            ].join(' ')}
                            onClick={() => isWideScreen() && onCreateOn(day)}
                        >
                            <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center gap-0.5 overflow-hidden md:items-stretch md:p-1">
                                <button
                                    type="button"
                                    aria-pressed={selected}
                                    aria-label={t('NOTEBOOK.DAY_LABEL', { day: day.getDate(), count: entries.length })}
                                    className="flex min-h-11 w-full shrink-0 flex-col items-center justify-center gap-1 md:min-h-0"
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
                                    {/* Mỗi thẻ cắt "…" đúng 1 dòng — ô nhỏ chỉ để nhận diện nhanh, bấm "+N" thì mở
                                        hộp thoại xem đủ danh sách ngày đó (không cắt, không giới hạn bề ngang/chiều cao). */}
                                    {entries.slice(0, VISIBLE_NOTES_PER_DAY).map(entry => (
                                        <DraggableDayChip key={entry.key} entry={entry} wrapsWeeks truncate />
                                    ))}
                                    {hidden > 0 ? (
                                        <button
                                            type="button"
                                            className="rounded-full bg-n-surface-hover px-1.5 py-0.5 text-center text-[0.6875rem] font-medium text-n-slate-11 hover:brightness-95"
                                            onClick={event => {
                                                event.stopPropagation();
                                                openDetail(day);
                                            }}
                                        >
                                            {t('NOTEBOOK.MORE', { count: hidden })}
                                        </button>
                                    ) : null}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
            <div className="md:hidden">{agenda}</div>
            <Dialog
                ref={detailDialogRef}
                title={detailDay ? dayTitle(detailDay) : ''}
                description={t('NOTEBOOK.ENTRY_COUNT', { count: detailEntries.length })}
                width="xl"
                overflowYAuto
                showCancelButton={false}
                showConfirmButton={false}
                showCloseButton
            >
                <div className="flex min-h-0 flex-col gap-1.5">
                    {detailEntries.map(entry => (
                        <DraggableDayChip key={entry.key} entry={entry} wrapsWeeks />
                    ))}
                </div>
            </Dialog>
        </div>
    );
}
