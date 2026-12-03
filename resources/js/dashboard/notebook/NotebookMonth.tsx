import type { ReactNode } from 'react';
import { isSameDay } from 'date-fns';

import { t } from '../../i18n';
import type { CalendarEntry } from './calendarEntry';
import DraggableDayChip from './DraggableDayChip';
import { dayKey, dayTitle, isInMonth, isToday, lunarDayLabel, monthGrid, weekdayLabel, WEEKS_IN_GRID } from './notebookCalendar';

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
            {/* Mọi ô ngày cao bằng nhau, ưu tiên hình vuông (theo bề ngang cột), giới hạn chiều cao tối
                đa để không phình to trên màn rộng; ghi chú tràn ô thì ẩn, hover vào ô để xem đủ. */}
            <div className="grid flex-none grid-cols-7 md:mx-6 md:mb-6 md:rounded-xl md:border md:border-n-weak md:bg-n-surface-panel">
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
                        // Ô ngoài CHỈ lo kích thước (vuông, cao tối đa) và không bao giờ đổi — đây là ô lưới thật,
                        // đổi overflow/kích thước của nó theo hover từng làm cả HÀNG co giãn lúc trỏ chuột vào
                        // (lưới CSS đo lại track theo nội dung ngay khi ô hết bị cắt). Lớp cắt nội dung nằm ở
                        // div con riêng; popover xem thêm là phần tử anh em của div đó nên không bao giờ bị cắt.
                        <div
                            key={dayKey(day)}
                            data-day-cell
                            className={[
                                'group relative flex min-w-0 flex-col items-center gap-0.5 md:aspect-square md:max-h-40 md:cursor-pointer md:items-stretch md:hover:bg-n-surface-hover md:hover:z-10',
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
                                    {/* Mỗi thẻ cắt "…" đúng 1 dòng — ô nhỏ chỉ để nhận diện nhanh, đọc đủ chữ thì
                                        xem ở bảng "xem thêm" bên dưới (không cắt, không giới hạn bề ngang/chiều cao). */}
                                    {entries.slice(0, VISIBLE_NOTES_PER_DAY).map(entry => (
                                        <DraggableDayChip key={entry.key} entry={entry} wrapsWeeks truncate />
                                    ))}
                                    {hidden > 0 ? (
                                        <span className="rounded-full bg-n-surface-hover px-1.5 py-0.5 text-center text-[0.6875rem] font-medium text-n-slate-11">
                                            {t('NOTEBOOK.MORE', { count: hidden })}
                                        </span>
                                    ) : null}
                                </div>
                            </div>
                            {/* Ngoài div cắt ở trên nên không bao giờ bị cắt theo; hover ra ô (không phải bấm) để xem đủ danh sách,
                                bảng rộng hơn hẳn bề ngang 1 ô và không cắt dòng — đọc được hết chữ, không chỉ 1 dòng.
                                Mở cạnh nào (trên/dưới, trái/phải) theo đúng vị trí ô trong lưới để không tràn màn hình
                                hay bị khung cuộn của lịch cắt mất, như popover của Google Calendar. */}
                            {entries.length > 0 && (
                                <div
                                    className={[
                                        'invisible absolute z-20 flex w-96 max-h-96 flex-col overflow-hidden rounded-2xl border border-n-weak bg-n-surface-raised opacity-0 shadow-overlay transition-opacity max-md:hidden group-hover:visible group-hover:opacity-100',
                                        index % 7 >= 4 ? 'end-0' : 'start-0',
                                        Math.floor(index / 7) >= WEEKS_IN_GRID - 2 ? 'bottom-full mb-1' : 'top-full mt-1',
                                    ].join(' ')}
                                    onClick={event => event.stopPropagation()}
                                >
                                    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-n-weak px-4 py-2.5">
                                        <span className="text-sm font-medium text-n-slate-12">{dayTitle(day)}</span>
                                        <span className="text-xs text-n-slate-10">{t('NOTEBOOK.ENTRY_COUNT', { count: entries.length })}</span>
                                    </div>
                                    <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto p-2.5">
                                        {entries.map(entry => (
                                            <DraggableDayChip key={entry.key} entry={entry} wrapsWeeks />
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
            <div className="md:hidden">{agenda}</div>
        </div>
    );
}
