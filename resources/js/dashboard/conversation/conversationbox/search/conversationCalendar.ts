import type { ConversationCalendarDay } from '../../api';

// Tháng viết "YYYY-MM", ngày viết "YYYY-MM-DD": cùng dạng máy chủ trả, so sánh chuỗi là so thời gian.
export type MonthKey = string;

export type HeatLevel = 0 | 1 | 2 | 3 | 4;

export interface CalendarSummary {
    firstDay: ConversationCalendarDay;
    totalMessages: number;
    activeDays: number;
    longestStreak: number;
}

const DAY_MS = 86_400_000;
const HEAT_LEVELS = 4;
// Tuần bắt đầu từ thứ Hai như lịch Việt Nam.
const WEEK_START_OFFSET = 1;

export function browserTimeZone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

export function todayKey(): string {
    const now = new Date();

    return dayKeyOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function dayKeyOf(year: number, month: number, day: number): string {
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function monthOf(dayKey: string): MonthKey {
    return dayKey.slice(0, 7);
}

export function shiftMonth(month: MonthKey, delta: number): MonthKey {
    const [year, monthNumber] = month.split('-').map(Number);
    const shifted = new Date(year, monthNumber - 1 + delta, 1);

    return dayKeyOf(shifted.getFullYear(), shifted.getMonth() + 1, 1).slice(0, 7);
}

// Ô của lịch tháng theo hàng tuần: null là ô trống trước ngày 1 và sau ngày cuối tháng.
export function monthCells(month: MonthKey): (string | null)[] {
    const [year, monthNumber] = month.split('-').map(Number);
    const daysInMonth = new Date(year, monthNumber, 0).getDate();
    const leading = (new Date(year, monthNumber - 1, 1).getDay() - WEEK_START_OFFSET + 7) % 7;
    const cells: (string | null)[] = Array.from({ length: leading }, () => null);

    for (let day = 1; day <= daysInMonth; day++) cells.push(dayKeyOf(year, monthNumber, day));
    while (cells.length % 7 !== 0) cells.push(null);

    return cells;
}

// Đậm nhạt so với ngày nhắn nhiều nhất của chính hội thoại này, để cả hội thoại ít tin cũng có ngày đậm.
export function heatLevel(count: number, busiestDayCount: number): HeatLevel {
    if (count <= 0 || busiestDayCount <= 0) return 0;

    return Math.min(HEAT_LEVELS, Math.max(1, Math.ceil((count / busiestDayCount) * HEAT_LEVELS))) as HeatLevel;
}

function dayIndex(dayKey: string): number {
    const [year, month, day] = dayKey.split('-').map(Number);

    return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
}

export function summarizeCalendar(days: ConversationCalendarDay[]): CalendarSummary | null {
    if (days.length === 0) return null;

    let longestStreak = 1;
    let streak = 1;
    for (let at = 1; at < days.length; at++) {
        streak = dayIndex(days[at].date) - dayIndex(days[at - 1].date) === 1 ? streak + 1 : 1;
        longestStreak = Math.max(longestStreak, streak);
    }

    return {
        firstDay: days[0],
        totalMessages: days.reduce((sum, day) => sum + day.count, 0),
        activeDays: days.length,
        longestStreak,
    };
}

export function weekdayLabels(locale: string): string[] {
    // 01/01/2024 là thứ Hai.
    return Array.from({ length: 7 }, (_, offset) =>
        new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(new Date(2024, 0, 1 + offset)),
    );
}

export function formatMonth(month: MonthKey, locale: string): string {
    const [year, monthNumber] = month.split('-').map(Number);

    return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(year, monthNumber - 1, 1));
}

export function formatDay(dayKey: string, locale: string): string {
    const [year, month, day] = dayKey.split('-').map(Number);

    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(year, month - 1, day));
}
