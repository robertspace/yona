import { useState } from 'react';
import type { ReactNode } from 'react';

import Button from 'dashboard/components-next/button/Button';
import Popover from 'dashboard/components-next/popover/Popover';
import { formatInLocale } from 'shared/helpers/timeHelper';
import { t } from '../../i18n';

const MONTHS_IN_YEAR = 12;
const YEARS_PER_PAGE = 12;
// Lưới năm mở ra với năm đang chọn ở giữa.
const YEARS_BEFORE = 5;

const monthLabel = (year: number, month: number) => t('CALENDARS.MONTH_LABEL', { month: month + 1, name: formatInLocale(new Date(year, month, 1), 'LLL') });

// Lưới chọn nhanh: mặc định là 12 tháng của một năm (mũi tên đổi năm); bấm năm thì thành lưới 12 năm.
function PickerGrid({ value, onPick }: { value: Date; onPick: (month: Date) => void }) {
    const [year, setYear] = useState(value.getFullYear());
    const [choosingYear, setChoosingYear] = useState(false);
    const [pageStart, setPageStart] = useState(value.getFullYear() - YEARS_BEFORE);
    const today = new Date();
    const cell = (selected: boolean, current: boolean) =>
        [
            'flex h-10 items-center justify-center rounded-lg text-sm tabular-nums max-md:h-11',
            selected ? 'bg-n-brand font-semibold text-white' : 'text-n-slate-12 hover:bg-n-surface-hover',
            !selected && current ? 'font-semibold text-n-blue-11' : '',
        ].join(' ');

    return (
        <div className="flex w-[min(18rem,calc(100vw-2rem))] flex-col gap-2 p-3 max-md:w-full">
            <div className="flex items-center justify-between">
                <Button type="button" sm slate ghost icon="i-lucide-chevron-left" aria-label={t('CALENDARS.PREVIOUS_YEARS')} onClick={() => (choosingYear ? setPageStart(pageStart - YEARS_PER_PAGE) : setYear(year - 1))} />
                <button type="button" className="rounded-lg px-3 py-1.5 text-sm font-semibold text-n-slate-12 hover:bg-n-surface-hover" onClick={() => {
                        setPageStart(year - YEARS_BEFORE);
                        setChoosingYear(!choosingYear);
                    }}>
                    {choosingYear ? `${pageStart} – ${pageStart + YEARS_PER_PAGE - 1}` : year}
                </button>
                <Button type="button" sm slate ghost icon="i-lucide-chevron-right" aria-label={t('CALENDARS.NEXT_YEARS')} onClick={() => (choosingYear ? setPageStart(pageStart + YEARS_PER_PAGE) : setYear(year + 1))} />
            </div>
            <div className="grid grid-cols-3 gap-1">
                {choosingYear
                    ? Array.from({ length: YEARS_PER_PAGE }, (_, offset) => pageStart + offset).map(candidate => (
                          <button
                              key={candidate}
                              type="button"
                              className={cell(candidate === value.getFullYear(), candidate === today.getFullYear())}
                              onClick={() => {
                                  setYear(candidate);
                                  setChoosingYear(false);
                              }}
                          >
                              {candidate}
                          </button>
                      ))
                    : Array.from({ length: MONTHS_IN_YEAR }, (_, month) => month).map(month => (
                          <button
                              key={month}
                              type="button"
                              className={cell(year === value.getFullYear() && month === value.getMonth(), year === today.getFullYear() && month === today.getMonth())}
                              onClick={() => onPick(new Date(year, month, 1))}
                          >
                              {monthLabel(year, month)}
                          </button>
                      ))}
            </div>
        </div>
    );
}

/** Bấm vào tên tháng là mở bảng chọn nhanh tháng/năm, để tới thẳng một tháng xa mà không phải bấm mũi tên nhiều lần. */
export default function MonthYearPicker({
    value,
    onPick,
    align = 'start',
    children,
}: {
    value: Date;
    onPick: (month: Date) => void;
    align?: 'start' | 'end';
    children: ReactNode;
}) {
    return (
        <Popover
            align={align}
            triggerClassName="inline-flex min-w-0"
            trigger={({ isOpen }) => (
                <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={isOpen}
                    aria-label={t('CALENDARS.PICK_MONTH')}
                    title={t('CALENDARS.PICK_MONTH')}
                    className="inline-flex min-w-0 items-center gap-1 rounded-lg px-1 text-start [font:inherit] hover:bg-n-surface-hover"
                >
                    {children}
                    <span aria-hidden className={`i-lucide-chevron-down size-4 shrink-0 text-n-slate-11 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
            )}
            content={({ hide }) => (
                <PickerGrid
                    value={value}
                    onPick={month => {
                        hide();
                        onPick(month);
                    }}
                />
            )}
        />
    );
}
