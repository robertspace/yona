import { useEffect, useRef, useState } from 'react';
import { usePage } from '@inertiajs/react';

import Button from 'dashboard/components-next/button/Button';
import Dialog from 'dashboard/components-next/dialog/Dialog';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../i18n';
import { fetchCalendarAccounts, removeCalendarAccount, updateCalendar } from './calendarAccountsApi';
import type { CalendarAccount, CalendarAccountsPayload, ConnectedCalendar } from './calendarAccountsApi';

/** Trạng thái các lịch đã nối, dùng chung cho cột trái (máy tính) và bảng trượt (điện thoại). */
export function useCalendarAccounts(accountId: number) {
    const [payload, setPayload] = useState<CalendarAccountsPayload>({ accounts: [], providers: [] });
    // Kết quả nối tài khoản (máy chủ gửi qua flash khi quay về từ nhà cung cấp).
    const connectOutcome = usePage<{ flash?: { alert?: string | null } }>().props.flash?.alert;

    useEffect(() => {
        if (connectOutcome) useAlert(connectOutcome);
    }, [connectOutcome]);

    useEffect(() => {
        fetchCalendarAccounts(accountId).then(setPayload).catch(() => undefined);
    }, [accountId]);

    const replaceCalendar = (updated: ConnectedCalendar) =>
        setPayload(current => ({
            ...current,
            accounts: current.accounts.map(account => ({
                ...account,
                calendars: account.calendars.map(calendar => (calendar.id === updated.id ? updated : calendar)),
            })),
        }));

    const toggleCalendar = (calendar: ConnectedCalendar) => {
        replaceCalendar({ ...calendar, is_visible: !calendar.is_visible });
        updateCalendar(accountId, calendar.id, { is_visible: !calendar.is_visible })
            .then(replaceCalendar)
            .catch(() => {
                replaceCalendar(calendar);
                useAlert(t('CALENDARS.UPDATE_FAILED'));
            });
    };

    const removeAccount = async (calendarAccount: CalendarAccount) => {
        await removeCalendarAccount(accountId, calendarAccount.id);
        setPayload(current => ({ ...current, accounts: current.accounts.filter(account => account.id !== calendarAccount.id) }));
    };

    const connectUrlOf = (provider: string) => payload.providers.find(option => option.key === provider)?.connect_url;
    const hasContent = payload.accounts.length > 0 || payload.providers.length > 0;

    return { ...payload, hasContent, connectUrlOf, toggleCalendar, removeAccount };
}

export type CalendarAccountsState = ReturnType<typeof useCalendarAccounts>;

function CalendarRow({ calendar, onToggle }: { calendar: ConnectedCalendar; onToggle: () => void }) {
    const color = calendar.color ?? 'rgb(var(--blue-9))';

    return (
        <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-n-slate-12 hover:bg-n-surface-hover md:min-h-8">
            <input
                type="checkbox"
                checked={calendar.is_visible}
                aria-label={t('CALENDARS.SHOW_CALENDAR', { name: calendar.name })}
                className="peer size-4 flex-none cursor-pointer appearance-none rounded border-2 transition-colors"
                style={{ borderColor: color, backgroundColor: calendar.is_visible ? color : 'transparent' }}
                onChange={onToggle}
            />
            <span className="min-w-0 flex-1 truncate" title={calendar.name}>{calendar.name}</span>
            {calendar.writable ? null : (
                <span className="i-lucide-eye size-3.5 flex-none text-n-slate-10" title={t('CALENDARS.READ_ONLY')} aria-label={t('CALENDARS.READ_ONLY')} />
            )}
        </label>
    );
}

function AccountSection({ calendarAccount, connectUrl, onToggle, onRemove }: {
    calendarAccount: CalendarAccount;
    connectUrl: string | undefined;
    onToggle: (calendar: ConnectedCalendar) => void;
    onRemove: () => void;
}) {
    return (
        <section className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1 ps-2">
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-n-slate-11" title={calendarAccount.email}>{calendarAccount.email}</span>
                <Button
                    sm
                    slate
                    ghost
                    icon="i-lucide-x"
                    className="max-md:!size-10"
                    aria-label={t('CALENDARS.REMOVE', { email: calendarAccount.email })}
                    title={t('CALENDARS.REMOVE', { email: calendarAccount.email })}
                    onClick={onRemove}
                />
            </div>
            {calendarAccount.needs_reauth ? (
                <div className="flex flex-col items-start gap-1 rounded-lg bg-n-amber-9/10 px-2 py-1.5 text-xs text-n-amber-11">
                    {t('CALENDARS.NEEDS_REAUTH')}
                    {connectUrl ? <Button sm amber faded label={t('CALENDARS.RECONNECT')} className="max-md:!h-10" onClick={() => window.location.assign(connectUrl)} /> : null}
                </div>
            ) : null}
            {calendarAccount.calendars.map(calendar => (
                <CalendarRow key={calendar.id} calendar={calendar} onToggle={() => onToggle(calendar)} />
            ))}
        </section>
    );
}

/** Các tài khoản lịch đã nối và lịch của từng tài khoản: bật/tắt hiện, nối thêm, gỡ. */
// Bảng trượt đã có tiêu đề riêng nên `showsTitle` chỉ bật ở cột trái.
export default function CalendarList({ state, showsTitle = true }: { state: CalendarAccountsState; showsTitle?: boolean }) {
    const { accounts, connectUrlOf, toggleCalendar, removeAccount } = state;
    const removeDialog = useRef<DialogHandle>(null);
    const [removing, setRemoving] = useState<CalendarAccount | null>(null);
    const [isRemoving, setIsRemoving] = useState(false);
    const googleConnectUrl = connectUrlOf('google');

    const askRemove = (calendarAccount: CalendarAccount) => {
        setRemoving(calendarAccount);
        removeDialog.current?.open();
    };

    const confirmRemove = async () => {
        if (!removing) return;
        setIsRemoving(true);

        try {
            await removeAccount(removing);
            removeDialog.current?.close();
            useAlert(t('CALENDARS.REMOVED'));
        } catch {
            useAlert(t('CALENDARS.UPDATE_FAILED'));
        } finally {
            setIsRemoving(false);
        }
    };

    return (
        <div className="flex flex-col gap-3">
            {showsTitle ? <h2 className="m-0 px-2 text-sm font-medium text-n-slate-12">{t('CALENDARS.TITLE')}</h2> : null}
            {accounts.length === 0 ? <p className="m-0 px-2 text-xs text-n-slate-11">{t('CALENDARS.EMPTY')}</p> : null}
            {accounts.map(calendarAccount => (
                <AccountSection
                    key={calendarAccount.id}
                    calendarAccount={calendarAccount}
                    connectUrl={connectUrlOf(calendarAccount.provider)}
                    onToggle={toggleCalendar}
                    onRemove={() => askRemove(calendarAccount)}
                />
            ))}
            {googleConnectUrl ? (
                <Button
                    sm
                    slate
                    faded
                    icon="i-lucide-calendar-plus"
                    label={t('CALENDARS.CONNECT_GOOGLE')}
                    className="self-start max-md:!h-10"
                    onClick={() => window.location.assign(googleConnectUrl)}
                />
            ) : null}

            <Dialog
                ref={removeDialog}
                type="alert"
                width="sm"
                title={t('CALENDARS.REMOVE_TITLE')}
                description={t('CALENDARS.REMOVE_DESCRIPTION', { email: removing?.email ?? '' })}
                confirmButtonLabel={t('CALENDARS.REMOVE_CONFIRM')}
                isLoading={isRemoving}
                disableConfirmButton={isRemoving}
                onConfirm={confirmRemove}
            />
        </div>
    );
}
