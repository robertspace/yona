import { format } from 'date-fns';

import { t } from '../../i18n';

// Cách lặp chọn được trong hộp sự kiện, dịch qua lại với dòng RRULE (RFC 5545) mà lịch ngoài dùng.
export type RepeatFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface RepeatRule {
    frequency: RepeatFrequency;
    interval: number;
    // Chỉ các ngày làm việc (Thứ Hai – Thứ Sáu) của nhịp hằng tuần.
    weekdaysOnly: boolean;
    end: { kind: 'never' } | { kind: 'until'; date: string } | { kind: 'count'; count: number };
}

const WEEKDAY_CODES = 'MO,TU,WE,TH,FR';

export const FREQUENCIES: readonly RepeatFrequency[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];

export function toRecurrence(rule: RepeatRule | null): string[] {
    if (!rule) return [];
    const parts = [`FREQ=${rule.weekdaysOnly ? 'WEEKLY' : rule.frequency}`];
    if (rule.interval > 1) parts.push(`INTERVAL=${rule.interval}`);
    if (rule.weekdaysOnly) parts.push(`BYDAY=${WEEKDAY_CODES}`);
    if (rule.end.kind === 'until') parts.push(`UNTIL=${rule.end.date.replaceAll('-', '')}`);
    if (rule.end.kind === 'count') parts.push(`COUNT=${rule.end.count}`);

    return [`RRULE:${parts.join(';')}`];
}

/** Đọc dòng RRULE về dạng hộp hiểu được; quy tắc phức tạp hơn (BYSETPOS, nhiều BYDAY lạ) thì null. */
export function fromRecurrence(lines: string[] | null): RepeatRule | null | 'custom' {
    const line = lines?.find(entry => entry.toUpperCase().startsWith('RRULE:'));
    if (!line) return null;
    const parts = Object.fromEntries(line.slice('RRULE:'.length).split(';').map(part => part.split('=') as [string, string]));
    const frequency = parts.FREQ as RepeatFrequency;
    if (!FREQUENCIES.includes(frequency)) return 'custom';
    const weekdaysOnly = parts.BYDAY === WEEKDAY_CODES;
    const knownKeys = ['FREQ', 'INTERVAL', 'UNTIL', 'COUNT', 'BYDAY', 'BYMONTHDAY', 'BYMONTH', 'WKST'];
    if (Object.keys(parts).some(key => !knownKeys.includes(key)) || (parts.BYDAY && !weekdaysOnly && parts.BYDAY.includes(','))) return 'custom';
    const until = parts.UNTIL ? `${parts.UNTIL.slice(0, 4)}-${parts.UNTIL.slice(4, 6)}-${parts.UNTIL.slice(6, 8)}` : null;

    return {
        frequency,
        interval: Number(parts.INTERVAL ?? 1),
        weekdaysOnly,
        end: until ? { kind: 'until', date: until } : parts.COUNT ? { kind: 'count', count: Number(parts.COUNT) } : { kind: 'never' },
    };
}

export function defaultUntil(from: Date): string {
    return format(new Date(from.getFullYear(), from.getMonth() + 3, from.getDate()), 'yyyy-MM-dd');
}

export function frequencyLabel(frequency: RepeatFrequency): string {
    return t(`CALENDARS.REPEAT_UNIT_${frequency}`);
}

