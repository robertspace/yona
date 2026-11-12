import { addDays, addYears, isBefore, setHours, setMinutes, startOfDay, startOfMinute } from 'date-fns';

// Đọc lời hẹn trong tin: "mai 9h", "thứ 6 tuần sau 14:30", "5 giờ chiều nay", "20/11".
// Có ngày không có giờ thì là việc cả ngày; có giờ không có ngày thì là lần tới của giờ đó.
// Không thấy gì thì trả null, ghi chú lưu không hẹn.
export interface DetectedDue {
    at: Date;
    allDay: boolean;
}

const WEEKDAY_WORDS: Record<string, number> = {
    'chủ nhật': 0,
    cn: 0,
    'thứ hai': 1,
    'thứ ba': 2,
    'thứ tư': 3,
    'thứ năm': 4,
    'thứ sáu': 5,
    'thứ bảy': 6,
};

const AFTERNOON_WORDS = ['chiều', 'tối', 'pm'];
const EVENING_HOUR = 20;
const NOON_HOUR = 12;

const BOUNDARY = '(?<![\\p{L}\\d])';
const END = '(?![\\p{L}\\d])';
const word = (pattern: string) => new RegExp(`${BOUNDARY}(?:${pattern})${END}`, 'iu');

const DATE_PATTERN = /(?<!\d)(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?!\d)/;
const CLOCK_PATTERN = /(?<!\d)(\d{1,2})\s*(?::|h(?!\p{L})|giờ)\s*(\d{2})?(?!\d)\s*(sáng|trưa|chiều|tối|am|pm)?/iu;

function dayOf(text: string, now: Date): Date | null {
    const date = text.match(DATE_PATTERN);
    if (date) {
        const [, day, month, year] = date;
        const fullYear = year ? (year.length === 2 ? 2000 + Number(year) : Number(year)) : now.getFullYear();
        const candidate = new Date(fullYear, Number(month) - 1, Number(day));
        if (candidate.getDate() !== Number(day)) return null;

        return !year && isBefore(candidate, startOfDay(now)) ? addYears(candidate, 1) : candidate;
    }

    const today = startOfDay(now);
    if (word('ngày kia|mốt').test(text)) return addDays(today, 2);
    if (word('ngày mai|mai|tomorrow').test(text)) return addDays(today, 1);
    if (word('hôm nay|nay|today|tonight').test(text)) return today;

    const weekday = text.match(word('thứ\\s*([2-7])|t([2-7])|chủ nhật|cn|thứ (?:hai|ba|tư|năm|sáu|bảy)'));
    if (weekday) {
        const digit = weekday[1] ?? weekday[2];
        const target = digit ? Number(digit) - 1 : WEEKDAY_WORDS[weekday[0].toLowerCase()];
        const ahead = (target - today.getDay() + 7) % 7;
        const nextWeek = word('tuần sau|tuần tới').test(text) ? 7 : 0;

        return addDays(today, ahead + nextWeek);
    }

    return null;
}

function clockOf(text: string): { hour: number; minute: number } | null {
    const clock = text.match(CLOCK_PATTERN);
    if (!clock) return word('tối nay|tonight').test(text) ? { hour: EVENING_HOUR, minute: 0 } : null;

    let hour = Number(clock[1]);
    const minute = Number(clock[2] ?? 0);
    const period = clock[3]?.toLowerCase();
    if (period && AFTERNOON_WORDS.includes(period) && hour < NOON_HOUR) hour += NOON_HOUR;
    if (hour > 23 || minute > 59) return null;

    return { hour, minute };
}

export function dueFromText(text: string, now: Date = new Date()): DetectedDue | null {
    const day = dayOf(text, now);
    const clock = clockOf(text);
    if (!day && !clock) return null;
    if (!clock) return { at: day!, allDay: true };

    const atClock = (base: Date) => startOfMinute(setMinutes(setHours(base, clock.hour), clock.minute));
    if (day) return { at: atClock(day), allDay: false };

    const today = atClock(now);

    return { at: isBefore(today, now) ? addDays(today, 1) : today, allDay: false };
}
