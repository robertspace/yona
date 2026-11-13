import { deleteJson, getJson, patchJson } from 'dashboard/helper/apiClient';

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
