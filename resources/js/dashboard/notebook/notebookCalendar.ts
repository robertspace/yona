import { addDays, addMonths, addWeeks, endOfMonth, format, isSameDay, isSameMonth, startOfDay, startOfMonth, startOfWeek } from 'date-fns';

import { formatInLocale } from 'shared/helpers/timeHelper';
import { lunarDateOf } from 'shared/helpers/lunarCalendar';
import { accountScopedUrl, conversationUrl } from 'dashboard/helper/URLHelper';
import { withFocusMessage } from 'dashboard/conversation/chatlist/listSearch';
import { t } from '../../i18n';
import type { NotebookNote } from './api';

export const WEEKS_IN_GRID = 6;
const DAYS_IN_WEEK = 7;
const WEEK_STARTS_ON = 1;

export const DAY_KEY_FORMAT = 'yyyy-MM-dd';

export const dayKey = (day: Date) => format(day, DAY_KEY_FORMAT);

// Lưới tháng luôn đủ 6 tuần, bắt đầu thứ Hai, để chiều cao lịch không nhảy giữa các tháng.
export function monthGrid(month: Date): Date[] {
    const first = startOfWeek(startOfMonth(month), { weekStartsOn: WEEK_STARTS_ON });

    return Array.from({ length: WEEKS_IN_GRID * DAYS_IN_WEEK }, (_, offset) => addDays(first, offset));
}

export type NotebookView = 'month' | 'week' | 'day' | 'list';

export const weekDays = (anchor: Date) => {
    const first = startOfWeek(anchor, { weekStartsOn: WEEK_STARTS_ON });

    return Array.from({ length: DAYS_IN_WEEK }, (_, offset) => addDays(first, offset));
};

// Những ngày kiểu xem đang hiện; Danh sách dùng cùng khoảng của tháng.
export function visibleDays(view: NotebookView, anchor: Date): Date[] {
    if (view === 'week') return weekDays(anchor);
    if (view === 'day') return [startOfDay(anchor)];

    return monthGrid(anchor);
}

export function viewRange(view: NotebookView, anchor: Date): { from: Date; to: Date } {
    const days = visibleDays(view, anchor);

    return { from: days[0], to: addDays(days[days.length - 1], 1) };
}

// Mũi tên trước/sau đi một tháng, một tuần hay một ngày theo kiểu xem.
export function stepAnchor(view: NotebookView, anchor: Date, direction: 1 | -1): Date {
    if (view === 'week') return addWeeks(anchor, direction);
    if (view === 'day') return addDays(anchor, direction);

    return startOfMonth(addMonths(anchor, direction));
}

export function viewTitle(view: NotebookView, anchor: Date): string {
    if (view === 'day') return `${dayTitle(anchor)}/${anchor.getFullYear()} · ${lunarDateTitle(anchor)}`;
    if (view !== 'week') return monthTitle(anchor);

    const days = weekDays(anchor);
    const first = days[0];
    const last = days[days.length - 1];

    return isSameMonth(first, last)
        ? t('NOTEBOOK.WEEK_TITLE_SAME_MONTH', { from: first.getDate(), to: last.getDate(), month: monthTitle(last) })
        : t('NOTEBOOK.WEEK_TITLE', { from: format(first, 'dd/MM'), to: format(last, 'dd/MM/yyyy') });
}

// Ghi chú cả ngày trước, rồi theo giờ hẹn.
export function notesByDay(notes: NotebookNote[]): Map<string, NotebookNote[]> {
    const byDay = new Map<string, NotebookNote[]>();
    const sorted = [...notes].sort((first, second) => {
        if (first.all_day !== second.all_day) return first.all_day ? -1 : 1;

        return new Date(first.due_at ?? 0).getTime() - new Date(second.due_at ?? 0).getTime();
    });

    sorted.forEach(note => {
        if (!note.due_at) return;
        const key = dayKey(new Date(note.due_at));
        byDay.set(key, [...(byDay.get(key) ?? []), note]);
    });

    return byDay;
}

export const isInMonth = (day: Date, month: Date) => day >= startOfMonth(month) && day <= endOfMonth(month);

export const isToday = (day: Date) => isSameDay(day, new Date());

export const noteTime = (note: NotebookNote) => (note.due_at && !note.all_day ? formatInLocale(new Date(note.due_at), 'h:mm a') : null);

const DAY_TITLE_PATTERN = 'EEEE, dd/MM';

export function dayTitle(day: Date): string {
    const title = formatInLocale(day, DAY_TITLE_PATTERN);

    return title.charAt(0).toUpperCase() + title.slice(1);
}

const LUNAR_NEW_MONTH_DAY = 1;
const LUNAR_FULL_MOON_DAY = 15;

// Ngày âm trong ô lịch: mùng 1 ghi kèm tháng (tháng nhuận có dấu nhuận), các ngày khác chỉ ghi ngày.
export function lunarDayLabel(day: Date): { label: string; isHighlighted: boolean } {
    const lunar = lunarDateOf(day);
    const isNewMonth = lunar.day === LUNAR_NEW_MONTH_DAY;
    const month = `${lunar.month}${lunar.isLeapMonth ? t('NOTEBOOK.LUNAR_LEAP_SHORT') : ''}`;

    return { label: isNewMonth ? `${lunar.day}/${month}` : String(lunar.day), isHighlighted: isNewMonth || lunar.day === LUNAR_FULL_MOON_DAY };
}

export function lunarDateTitle(day: Date): string {
    const lunar = lunarDateOf(day);

    return t(lunar.isLeapMonth ? 'NOTEBOOK.LUNAR_DATE_LEAP' : 'NOTEBOOK.LUNAR_DATE', { day: lunar.day, month: lunar.month });
}

export const monthTitle = (month: Date) =>
    t('NOTEBOOK.MONTH_TITLE', { month: month.getMonth() + 1, year: month.getFullYear(), name: formatInLocale(month, 'LLLL') });

const WEEKDAY_KEYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

export const weekdayLabel = (day: Date) => t(`DAYS_OF_WEEK.SHORT.${WEEKDAY_KEYS[day.getDay()]}`);

export function noteSourceUrl(accountId: number, note: NotebookNote): string | null {
    const source = note.source;
    if (!source) return null;
    const path = conversationUrl({ accountId, id: source.conversation_id });

    return source.message_id ? withFocusMessage(path, source.message_id) : path;
}

export const notebookUrl = (accountId: number) => accountScopedUrl(accountId, 'notebook');
