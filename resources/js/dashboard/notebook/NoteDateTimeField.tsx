import { useEffect, useState } from 'react';
import { format, isValid, parse } from 'date-fns';

import Button from 'dashboard/components-next/button/Button';
import { t } from '../../i18n';
import MiniMonth from './MiniMonth';

// Giá trị trao đổi với hộp ghi chú giữ đúng dạng của ô ngày giờ HTML ("yyyy-MM-dd" hoặc "yyyy-MM-dd'T'HH:mm"),
// còn phần hiển thị luôn là ngày/tháng/năm và giờ 24h, không phụ thuộc ngôn ngữ của trình duyệt.
const VALUE_DATE_FORMAT = 'yyyy-MM-dd';
const DISPLAY_DATE_FORMAT = 'dd/MM/yyyy';
const CLOCK_FORMAT = 'HH:mm';
const DEFAULT_CLOCK = '09:00';

function splitValue(value: string): { date: Date | null; clock: string } {
    const [datePart, clockPart] = value.split('T');
    const date = datePart ? parse(datePart, VALUE_DATE_FORMAT, new Date()) : null;

    return { date: date && isValid(date) ? date : null, clock: clockPart ?? DEFAULT_CLOCK };
}

// Nhận giờ gõ tự do: "9", "930", "0930", "9:30", "9h30", "21h". Không hiểu được thì trả về null.
function parseClock(typed: string): string | null {
    const digits = typed.trim().toLowerCase().replace(/h$/, '').split(/[:h.\s]/).filter(Boolean);
    let hours: number;
    let minutes: number;
    if (digits.length >= 2) {
        hours = Number(digits[0]);
        minutes = Number(digits[1]);
    } else if (digits.length === 1 && /^\d{1,4}$/.test(digits[0])) {
        const raw = digits[0];
        hours = Number(raw.length <= 2 ? raw : raw.slice(0, raw.length - 2));
        minutes = raw.length <= 2 ? 0 : Number(raw.slice(-2));
    } else {
        return null;
    }
    if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours > 23 || minutes > 59) return null;

    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

// Ô chọn ngày (và giờ nếu không phải cả ngày): bấm ngày là mở lịch nhỏ ngay bên dưới (nằm trong hộp thoại,
// không nổi ra ngoài vì hộp thoại chiếm lớp trên cùng), giờ gõ thẳng theo 24h.
export default function NoteDateTimeField({
    value,
    allDay,
    label,
    onChange,
}: {
    value: string;
    allDay: boolean;
    label: string;
    onChange: (value: string) => void;
}) {
    const { date, clock } = splitValue(value);
    const [isPicking, setIsPicking] = useState(false);
    const [typedClock, setTypedClock] = useState(value ? clock : '');

    useEffect(() => {
        setTypedClock(value ? splitValue(value).clock : '');
    }, [value]);

    const emit = (day: Date, nextClock: string) => onChange(allDay ? format(day, VALUE_DATE_FORMAT) : `${format(day, VALUE_DATE_FORMAT)}T${nextClock}`);

    const pickDay = (day: Date) => {
        setIsPicking(false);
        emit(day, clock);
    };

    const commitClock = () => {
        const parsed = parseClock(typedClock);
        if (!parsed) {
            setTypedClock(value ? clock : '');
            return;
        }
        emit(date ?? new Date(), parsed);
    };

    return (
        <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex min-w-0 gap-2">
                <button
                    type="button"
                    aria-label={label}
                    aria-expanded={isPicking}
                    className={`field-base !mb-0 flex h-10 min-w-0 flex-1 items-center justify-between gap-2 text-start tabular-nums max-md:h-11 ${date ? 'text-n-slate-12' : 'text-n-slate-10'}`}
                    onClick={() => setIsPicking(current => !current)}
                >
                    {date ? format(date, DISPLAY_DATE_FORMAT) : t('NOTEBOOK.PICK_DATE')}
                    <span aria-hidden className="i-lucide-calendar size-4 shrink-0 text-n-slate-11" />
                </button>
                {allDay ? null : (
                    <input
                        type="text"
                        inputMode="numeric"
                        aria-label={t('NOTEBOOK.TIME')}
                        placeholder={CLOCK_FORMAT}
                        value={typedClock}
                        className="field-base !mb-0 h-10 !w-20 shrink-0 text-center tabular-nums max-md:h-11"
                        onChange={event => setTypedClock(event.target.value)}
                        onBlur={commitClock}
                        onKeyDown={event => {
                            if (event.key === 'Enter') {
                                event.preventDefault();
                                commitClock();
                            }
                        }}
                    />
                )}
            </div>
            {isPicking ? <MiniMonth selected={date} onPick={pickDay} /> : null}
        </div>
    );
}
