import { ApiError, deleteJson, getJson, patchJson, postJson } from 'dashboard/helper/apiClient';
import type { NotebookNote } from './api';

export interface ConnectedCalendar {
    id: number;
    calendar_account_id: number;
    name: string;
    timezone: string | null;
    color: string | null;
    access_role: 'owner' | 'writer' | 'reader' | 'free_busy';
    writable: boolean;
    is_primary: boolean;
    is_visible: boolean;
}

export interface CalendarAccount {
    id: number;
    provider: string;
    email: string;
    display_name: string | null;
    needs_reauth: boolean;
    calendars: ConnectedCalendar[];
}

export interface CalendarProviderOption {
    key: string;
    // Màu riêng cho sự kiện nhà cung cấp hỗ trợ (hex).
    event_colors: string[];
    connect_url: string;
}

export interface CalendarAccountsPayload {
    accounts: CalendarAccount[];
    providers: CalendarProviderOption[];
}

const accountsUrl = (accountId: number) => `/api/v1/accounts/${accountId}/calendar_accounts`;

export function fetchCalendarAccounts(accountId: number): Promise<CalendarAccountsPayload> {
    return getJson<CalendarAccountsPayload>(accountsUrl(accountId));
}

export function removeCalendarAccount(accountId: number, calendarAccountId: number): Promise<void> {
    return deleteJson<void>(`${accountsUrl(accountId)}/${calendarAccountId}`);
}

export function updateCalendar(accountId: number, calendarId: number, changes: { is_visible?: boolean; color?: string }): Promise<ConnectedCalendar> {
    return patchJson<ConnectedCalendar>(`/api/v1/accounts/${accountId}/calendars/${calendarId}`, changes);
}

export interface CalendarEventAttendee {
    email: string;
    name: string | null;
    response: 'needsAction' | 'declined' | 'tentative' | 'accepted';
    organizer: boolean;
    self: boolean;
    optional: boolean;
}

export interface CalendarEvent {
    id: number;
    calendar_id: number;
    title: string;
    description: string | null;
    location: string | null;
    starts_at: string;
    // Mốc kết thúc không tính; sự kiện cả ngày kết thúc lúc nửa đêm của ngày sau.
    ends_at: string;
    all_day: boolean;
    recurring: boolean;
    status: 'confirmed' | 'tentative';
    color: string | null;
    conference_url: string | null;
    organizer_email: string | null;
    attendees: CalendarEventAttendee[];
    self_response: CalendarEventAttendee['response'] | null;
    reminders: { use_default: boolean; minutes: number[] };
    busy: boolean;
    // Đã xong: đánh dấu riêng ở Yona, lịch ngoài không có trạng thái này.
    completed_at: string | null;
    // Chủ lịch là người tổ chức và lịch cho ghi: sửa, xoá được.
    editable: boolean;
    // Chủ lịch là khách được mời: trả lời lời mời được.
    can_respond: boolean;
}

export interface CalendarEventDetail extends CalendarEvent {
    // Quy tắc lặp của cả chuỗi (dòng RRULE...), sự kiện không lặp thì null.
    recurrence: string[] | null;
}

export type RecurringScope = 'this' | 'following' | 'all';

export type InvitationResponse = 'accepted' | 'declined' | 'tentative';

export interface CalendarEventChanges {
    calendar_id: number;
    title: string;
    description: string | null;
    location: string | null;
    starts_at: string;
    // Cả ngày: nửa đêm sau ngày cuối (mốc không tính).
    ends_at: string;
    all_day: boolean;
    color: string | null;
    attendees: string[];
    reminders: { use_default: boolean; minutes: number[] };
    // Không gửi = giữ quy tắc lặp đang có; mảng rỗng = không lặp.
    recurrence?: string[];
    with_meeting?: boolean;
    notify_guests: boolean;
    scope?: RecurringScope;
}

export async function fetchCalendarEventsBetween(accountId: number, from: Date, to: Date): Promise<CalendarEvent[]> {
    const query = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });

    return (await getJson<{ payload: CalendarEvent[] }>(`/api/v1/accounts/${accountId}/calendar_events?${query.toString()}`)).payload;
}

const eventsUrl = (accountId: number) => `/api/v1/accounts/${accountId}/calendar_events`;

export function fetchCalendarEvent(accountId: number, eventId: number): Promise<CalendarEventDetail> {
    return getJson<CalendarEventDetail>(`${eventsUrl(accountId)}/${eventId}`);
}

export function createCalendarEvent(accountId: number, changes: CalendarEventChanges): Promise<void> {
    return postJson<void>(eventsUrl(accountId), { ...changes });
}

export function updateCalendarEvent(accountId: number, eventId: number, changes: CalendarEventChanges): Promise<void> {
    return patchJson<void>(`${eventsUrl(accountId)}/${eventId}`, { ...changes });
}

export function deleteCalendarEvent(accountId: number, eventId: number, scope: RecurringScope, notifyGuests: boolean): Promise<void> {
    const query = new URLSearchParams({ scope, notify_guests: notifyGuests ? '1' : '0' });

    return deleteJson<void>(`${eventsUrl(accountId)}/${eventId}?${query.toString()}`);
}

export function setCalendarEventCompleted(accountId: number, eventId: number, completed: boolean): Promise<CalendarEvent> {
    return patchJson<CalendarEvent>(`${eventsUrl(accountId)}/${eventId}/completion`, { completed });
}

export function respondToCalendarEvent(accountId: number, eventId: number, response: InvitationResponse): Promise<void> {
    return postJson<void>(`${eventsUrl(accountId)}/${eventId}/response`, { response });
}

// Câu báo lỗi theo mã máy chủ trả về khi ghi sang lịch ngoài.
export function calendarWriteErrorKey(error: unknown): string {
    const code = error instanceof ApiError ? error.body?.error : undefined;

    if (code === 'conflict') return 'CALENDARS.ERROR_CONFLICT';
    if (code === 'reauth') return 'CALENDARS.ERROR_REAUTH';

    return 'CALENDARS.ERROR_WRITE';
}

// Sự kiện vừa đổi do người dùng ghi ở Yona: trang Lịch nạp lại ngay, không chờ máy chủ báo.
const EVENTS_CHANGED = 'yona:calendar-events-changed';

export function announceCalendarEventsChanged(): void {
    window.dispatchEvent(new Event(EVENTS_CHANGED));
}

export function onCalendarEventsChanged(listener: () => void): () => void {
    window.addEventListener(EVENTS_CHANGED, listener);

    return () => window.removeEventListener(EVENTS_CHANGED, listener);
}

export async function searchCalendar(accountId: number, text: string): Promise<{ notes: NotebookNote[]; events: CalendarEvent[] }> {
    const query = new URLSearchParams({ q: text });

    return getJson<{ notes: NotebookNote[]; events: CalendarEvent[] }>(`/api/v1/accounts/${accountId}/calendar_search?${query.toString()}`);
}
