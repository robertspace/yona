import { addDays, endOfMonth, format, isSameDay, startOfMonth, startOfWeek } from 'date-fns';

import { formatInLocale } from 'shared/helpers/timeHelper';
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

export function gridRange(month: Date): { from: Date; to: Date } {
    const days = monthGrid(month);

    return { from: days[0], to: addDays(days[days.length - 1], 1) };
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
