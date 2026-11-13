import { useEffect, useMemo, useRef, useState } from 'react';
import { usePage } from '@inertiajs/react';

import Button from 'dashboard/components-next/button/Button';
import Dialog from 'dashboard/components-next/dialog/Dialog';
import Icon from 'dashboard/components-next/icon/Icon';
import Popover from 'dashboard/components-next/popover/Popover';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../i18n';
import { fetchCalendarAccounts, removeCalendarAccount, updateCalendar } from './calendarAccountsApi';
import type { CalendarAccount, CalendarAccountsPayload, ConnectedCalendar } from './calendarAccountsApi';

// Bật/tắt ghi chú Yona trên lịch là tuỳ chọn hiển thị của riêng trình duyệt này.
function useNotesVisibility(accountId: number): [boolean, () => void] {
    const storageKey = `yona.calendar.notes-hidden.${accountId}`;
    const [visible, setVisible] = useState(() => {
        try {
            return window.localStorage.getItem(storageKey) !== '1';
        } catch {
            return true;
        }
    });

    const toggle = () =>
        setVisible(current => {
            try {
                window.localStorage.setItem(storageKey, current ? '1' : '0');
            } catch {
                // Không lưu được thì chỉ giữ cho lần xem này.
            }

            return !current;
        });

    return [visible, toggle];
}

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

    const changeColor = (calendar: ConnectedCalendar, color: string) => {
        replaceCalendar({ ...calendar, color });
        updateCalendar(accountId, calendar.id, { color })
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
    const calendars = useMemo(() => payload.accounts.flatMap(account => account.calendars), [payload.accounts]);
    // Lịch tạo/sửa sự kiện được: có quyền ghi và tài khoản chưa mất quyền.
    const writableCalendars = useMemo(
        () => payload.accounts.filter(account => !account.needs_reauth).flatMap(account => account.calendars.filter(calendar => calendar.writable)),
        [payload.accounts],
    );
    const eventColorsOf = (calendar: ConnectedCalendar | undefined) => {
        const provider = payload.accounts.find(account => account.id === calendar?.calendar_account_id)?.provider;

        return payload.providers.find(option => option.key === provider)?.event_colors ?? [];
    };
    const [notesVisible, toggleNotes] = useNotesVisibility(accountId);

    return { ...payload, calendars, writableCalendars, eventColorsOf, notesVisible, toggleNotes, connectUrlOf, toggleCalendar, changeColor, removeAccount };
}

export type CalendarAccountsState = ReturnType<typeof useCalendarAccounts>;

// Bảng màu lịch quen thuộc của Google Calendar, để màu đổi ở Yona cũng là màu người dùng đã quen.
const CALENDAR_COLORS = [
    '#ac725e', '#d06b64', '#f83a22', '#fa573c', '#ff7537', '#ffad46', '#42d692', '#16a765',
    '#7bd148', '#b3dc6c', '#fbe983', '#fad165', '#92e1c0', '#9fe1e7', '#9fc6e7', '#4986e7',
    '#9a9cff', '#b99aff', '#c2c2c2', '#cabdbf', '#cca6ac', '#f691b2', '#cd74e6', '#a47ae2',
];

const YONA_CALENDAR_COLOR = 'rgb(var(--blue-9))';

function ColorMenu({ calendar, onChange }: { calendar: ConnectedCalendar; onChange: (color: string) => void }) {
    const label = t('CALENDARS.CHANGE_COLOR', { name: calendar.name });

    return (
        <Popover
            align="end"
            trigger={() => (
                <span
                    role="button"
                    tabIndex={0}
                    aria-label={label}
                    title={label}
                    className="grid size-10 place-content-center rounded-lg text-n-slate-11 hover:bg-n-surface-hover group-hover:visible md:invisible md:size-7 md:focus-visible:visible"
                >
                    <Icon icon="i-lucide-palette" className="size-4" />
                </span>
            )}
            content={({ hide }) => (
                <div role="radiogroup" aria-label={label} className="grid grid-cols-6 gap-2 p-3">
                    {CALENDAR_COLORS.map(color => (
                        <button
                            key={color}
                            type="button"
                            role="radio"
                            aria-checked={calendar.color === color}
                            aria-label={color}
                            className="grid size-8 place-content-center rounded-full transition-transform hover:scale-110 max-md:size-9"
                            style={{ backgroundColor: color }}
                            onClick={() => {
                                onChange(color);
                                hide();
                            }}
                        >
                            {calendar.color === color ? <Icon icon="i-lucide-check" className="size-4 text-white" /> : null}
                        </button>
                    ))}
                </div>
            )}
        />
    );
}

// Một dòng lịch: ô tick mang màu lịch kiêm công tắc hiện, tên, dấu chỉ xem, nút đổi màu (hiện khi rê chuột).
function CalendarRow({ name, color, checked, readOnly = false, onToggle, colorMenu }: {
    name: string;
    color: string;
    checked: boolean;
    readOnly?: boolean;
    onToggle: () => void;
    colorMenu?: React.ReactNode;
}) {
    return (
        <div className="group flex min-h-10 items-center rounded-lg hover:bg-n-surface-hover md:min-h-8">
            <label className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-3 px-2 text-sm text-n-slate-12 md:min-h-8">
                <input
                    type="checkbox"
                    checked={checked}
                    aria-label={t('CALENDARS.SHOW_CALENDAR', { name })}
                    className="size-4 flex-none cursor-pointer appearance-none rounded border-2 transition-colors"
                    style={{ borderColor: color, backgroundColor: checked ? color : 'transparent' }}
                    onChange={onToggle}
                />
                <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
                {readOnly ? <span className="i-lucide-eye size-3.5 flex-none text-n-slate-10" title={t('CALENDARS.READ_ONLY')} aria-label={t('CALENDARS.READ_ONLY')} /> : null}
            </label>
            {colorMenu}
        </div>
    );
}

function AccountSection({ calendarAccount, connectUrl, onToggle, onColorChange, onRemove }: {
    calendarAccount: CalendarAccount;
    connectUrl: string | undefined;
    onToggle: (calendar: ConnectedCalendar) => void;
    onColorChange: (calendar: ConnectedCalendar, color: string) => void;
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
                <CalendarRow
                    key={calendar.id}
                    name={calendar.name}
                    color={calendar.color ?? YONA_CALENDAR_COLOR}
                    checked={calendar.is_visible}
                    readOnly={!calendar.writable}
                    onToggle={() => onToggle(calendar)}
                    colorMenu={<ColorMenu calendar={calendar} onChange={color => onColorChange(calendar, color)} />}
                />
            ))}
        </section>
    );
}

/** Lịch Yona và các tài khoản lịch đã nối với lịch của từng tài khoản: bật/tắt hiện, đổi màu, nối thêm, gỡ. */
// Bảng trượt đã có tiêu đề riêng nên `showsTitle` chỉ bật ở cột trái.
export default function CalendarList({ state, showsTitle = true }: { state: CalendarAccountsState; showsTitle?: boolean }) {
    const { accounts, notesVisible, toggleNotes, connectUrlOf, toggleCalendar, changeColor, removeAccount } = state;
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
            <CalendarRow name={t('CALENDARS.YONA_CALENDAR')} color={YONA_CALENDAR_COLOR} checked={notesVisible} onToggle={toggleNotes} />
            {accounts.length === 0 && googleConnectUrl ? <p className="m-0 px-2 text-xs text-n-slate-11">{t('CALENDARS.EMPTY')}</p> : null}
            {accounts.map(calendarAccount => (
                <AccountSection
                    key={calendarAccount.id}
                    calendarAccount={calendarAccount}
                    connectUrl={connectUrlOf(calendarAccount.provider)}
                    onToggle={toggleCalendar}
                    onColorChange={changeColor}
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
