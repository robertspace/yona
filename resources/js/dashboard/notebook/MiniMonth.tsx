import { useEffect, useState } from 'react';
import { addMonths, isSameDay, startOfMonth } from 'date-fns';

import Button from 'dashboard/components-next/button/Button';
import { t } from '../../i18n';
import MonthYearPicker from './MonthYearPicker';
import { dayKey, isInMonth, isToday, monthGrid, monthTitle, weekdayLabel } from './notebookCalendar';

// Lịch tháng nhỏ để chọn ngày: trong ô ngày của hộp ghi chú, và ở cột trái trang Lịch (`compact`, theo ngày đang xem).
export default function MiniMonth({ selected, onPick, compact = false }: { selected: Date | null; onPick: (day: Date) => void; compact?: boolean }) {
    const [month, setMonth] = useState(() => startOfMonth(selected ?? new Date()));
    const days = monthGrid(month);
    const selectedMonthKey = selected ? dayKey(startOfMonth(selected)) : null;

    // Ngày đang chọn đổi sang tháng khác (bấm Hôm nay, mũi tên của trang) thì lịch nhỏ đi theo.
    useEffect(() => {
        if (selected) setMonth(startOfMonth(selected));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedMonthKey]);

    return (
        <div className={`flex flex-col gap-1 ${compact ? '' : 'rounded-xl border border-n-weak p-2'}`}>
            <div className="flex items-center justify-between">
                <Button type="button" xs slate ghost icon="i-lucide-chevron-left" aria-label={t('NOTEBOOK.PREVIOUS_MONTH')} onClick={() => setMonth(addMonths(month, -1))} />
                {compact ? (
                    <MonthYearPicker value={month} onPick={picked => setMonth(startOfMonth(picked))}>
                        <span className="text-sm font-semibold text-n-slate-12">{monthTitle(month)}</span>
                    </MonthYearPicker>
                ) : (
                    <span className="text-sm font-semibold text-n-slate-12">{monthTitle(month)}</span>
                )}
                <Button type="button" xs slate ghost icon="i-lucide-chevron-right" aria-label={t('NOTEBOOK.NEXT_MONTH')} onClick={() => setMonth(addMonths(month, 1))} />
            </div>
            <div className="grid grid-cols-7 text-center">
                {days.slice(0, 7).map(day => (
                    <span key={`label-${dayKey(day)}`} className="py-1 text-[0.6875rem] font-medium text-n-slate-11">
                        {weekdayLabel(day)}
                    </span>
                ))}
                {days.map(day => {
                    const picked = selected && isSameDay(day, selected);

                    return (
                        <button
                            key={dayKey(day)}
                            type="button"
                            className={[
                                'mx-auto grid place-content-center rounded-full tabular-nums',
                                compact ? 'size-7 text-xs' : 'size-9 text-sm',
                                picked ? 'bg-n-brand font-semibold text-white' : 'hover:bg-n-surface-hover',
                                !picked && isToday(day) ? 'font-semibold text-n-blue-11' : '',
                                !picked && !isToday(day) ? (isInMonth(day, month) ? 'text-n-slate-12' : 'text-n-slate-10') : '',
                            ].join(' ')}
                            onClick={() => onPick(day)}
                        >
                            {day.getDate()}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
