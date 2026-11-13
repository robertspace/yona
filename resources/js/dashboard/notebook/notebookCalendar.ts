import { addDays, addMonths, addWeeks, eachDayOfInterval, endOfMonth, format, isSameDay, isSameMonth, isValid, parse, startOfDay, startOfMonth, startOfWeek } from 'date-fns';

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

export type NotebookView = 'month' | 'week' | 'day' | 'gantt' | 'list';

export const monthDays = (anchor: Date) => eachDayOfInterval({ start: startOfMonth(anchor), end: endOfMonth(anchor) });

// Phần thời gian chung của ghi chú và sự kiện trên lịch.
export type Timed = Pick<NotebookNote, 'starts_at' | 'due_at' | 'all_day'>;

// Mục có khoảng thời gian bắt đầu ở starts_at; không có thì bắt đầu và kết thúc cùng ở due_at.
export const entryStart = (entry: Timed) => new Date(entry.starts_at ?? entry.due_at!);

// Khoảng thời gian kéo qua hơn một ngày: lưới giờ đặt nó ở hàng cả ngày, Gantt vẽ thành thanh dài.
export const spansDays = (entry: Timed) => Boolean(entry.starts_at && entry.due_at && !isSameDay(new Date(entry.starts_at), new Date(entry.due_at)));

export const weekDays = (anchor: Date) => {
    const first = startOfWeek(anchor, { weekStartsOn: WEEK_STARTS_ON });

    return Array.from({ length: DAYS_IN_WEEK }, (_, offset) => addDays(first, offset));
};

// Những ngày kiểu xem đang hiện; Danh sách dùng cùng khoảng của tháng.
export function visibleDays(view: NotebookView, anchor: Date): Date[] {
    if (view === 'week') return weekDays(anchor);
    if (view === 'day') return [startOfDay(anchor)];
    if (view === 'gantt') return monthDays(anchor);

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
    if (view === 'gantt') return monthTitle(anchor);
    if (view === 'day') return `${dayTitle(anchor)}/${anchor.getFullYear()} · ${lunarDateTitle(anchor)}`;
    if (view !== 'week') return monthTitle(anchor);

    const days = weekDays(anchor);
    const first = days[0];
    const last = days[days.length - 1];

    return isSameMonth(first, last)
        ? t('NOTEBOOK.WEEK_TITLE_SAME_MONTH', { from: first.getDate(), to: last.getDate(), month: monthTitle(last) })
        : t('NOTEBOOK.WEEK_TITLE', { from: format(first, 'dd/MM'), to: format(last, 'dd/MM/yyyy') });
}

// Mục nằm ở mọi ngày nó đi qua; trong một ngày: cả ngày và kéo nhiều ngày trước, rồi theo giờ bắt đầu.
export function entriesByDay<T extends Timed>(entries: T[]): Map<string, T[]> {
    const byDay = new Map<string, T[]>();
    const isWholeDay = (entry: T) => entry.all_day || spansDays(entry);
    const sorted = entries
        .filter(entry => entry.due_at)
        .sort((first, second) => {
            if (isWholeDay(first) !== isWholeDay(second)) return isWholeDay(first) ? -1 : 1;

            return entryStart(first).getTime() - entryStart(second).getTime();
        });

    sorted.forEach(entry => {
        eachDayOfInterval({ start: startOfDay(entryStart(entry)), end: startOfDay(new Date(entry.due_at!)) }).forEach(day => {
            const key = dayKey(day);
            byDay.set(key, [...(byDay.get(key) ?? []), entry]);
        });
    });

    return byDay;
}

export const isInMonth = (day: Date, month: Date) => day >= startOfMonth(month) && day <= endOfMonth(month);

export const isToday = (day: Date) => isSameDay(day, new Date());

const clock = (at: Date) => formatInLocale(at, 'h:mm a');

// Chỗ duy nhất giờ của khoảng thời gian được phép xuống dòng; mỗi mốc giờ giữ nguyên một khối.
export const TIME_RANGE_SEPARATOR = '–';

// Giờ hiện trên thẻ: một mốc là giờ hẹn, khoảng thời gian trong ngày là "giờ đầu–giờ cuối".
export function entryTime(entry: Timed): string | null {
    if (!entry.due_at || entry.all_day || spansDays(entry)) return null;

    return entry.starts_at ? `${clock(new Date(entry.starts_at))}${TIME_RANGE_SEPARATOR}${clock(new Date(entry.due_at))}` : clock(new Date(entry.due_at));
}

// Ngày giờ đầy đủ cho thẻ xem nhanh: "Thứ Năm, 12/11 · 14:00–15:00", hoặc từ ngày tới ngày.
export function entryWhen(entry: Timed): string {
    if (!entry.due_at) return '';
    const due = new Date(entry.due_at);
    if (spansDays(entry)) return `${dayTitle(entryStart(entry))} – ${dayTitle(due)}`;
    const time = entryTime(entry);

    return time ? `${dayTitle(due)} · ${time}` : `${dayTitle(due)} · ${t('NOTEBOOK.ALL_DAY')}`;
}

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

// Đường dẫn trang Sổ tay trong account; route PHP cùng tên đường dẫn (routes/web.php).
export const NOTEBOOK_PAGE_PATH = 'calendar';

export const notebookUrl = (accountId: number) => accountScopedUrl(accountId, NOTEBOOK_PAGE_PATH);

const NOTEBOOK_VIEWS: readonly NotebookView[] = ['month', 'week', 'day', 'gantt', 'list'];

// Kiểu xem và ngày đang xem nằm trên URL (?view=week&date=2026-12-05) để tải lại trang vẫn ở đúng chỗ.
export function readNotebookLocation(search: string): { view: NotebookView; day: Date } {
    const params = new URLSearchParams(search);
    const view = NOTEBOOK_VIEWS.find(candidate => candidate === params.get('view')) ?? 'month';
    const day = params.get('date') ? parse(params.get('date')!, DAY_KEY_FORMAT, new Date()) : new Date();

    return { view, day: startOfDay(isValid(day) ? day : new Date()) };
}

export function writeNotebookLocation(view: NotebookView, day: Date): void {
    const url = new URL(window.location.href);
    url.searchParams.set('view', view);
    url.searchParams.set('date', dayKey(day));
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
}
