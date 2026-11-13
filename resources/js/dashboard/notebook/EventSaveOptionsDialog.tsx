import { useEffect, useRef, useState } from 'react';

import Dialog from 'dashboard/components-next/dialog/Dialog';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import Switch from 'dashboard/components-next/switch/Switch';
import { t } from '../../i18n';
import type { RecurringScope } from './calendarAccountsApi';

const SCOPES: readonly RecurringScope[] = ['this', 'following', 'all'];

export interface EventSaveOptions {
    scope: RecurringScope;
    notifyGuests: boolean;
}

// Hỏi trước khi lưu hoặc xoá: sự kiện lặp thì áp cho lần nào, có khách thì có gửi email cho khách không.
export default function EventSaveOptionsDialog({
    action,
    asksScope,
    asksNotify,
    onConfirm,
    onClose,
}: {
    action: 'save' | 'delete';
    asksScope: boolean;
    asksNotify: boolean;
    onConfirm: (options: EventSaveOptions) => void;
    onClose: () => void;
}) {
    const dialogRef = useRef<DialogHandle>(null);
    const [scope, setScope] = useState<RecurringScope>('this');
    const [notifyGuests, setNotifyGuests] = useState(true);

    useEffect(() => {
        dialogRef.current?.open();
    }, []);

    return (
        <Dialog
            ref={dialogRef}
            type={action === 'delete' ? 'alert' : 'edit'}
            width="sm"
            title={t(action === 'delete' ? 'CALENDARS.DELETE_EVENT_TITLE' : 'CALENDARS.SAVE_EVENT_TITLE')}
            confirmButtonLabel={t(action === 'delete' ? 'CALENDARS.DELETE_EVENT' : 'CALENDARS.SAVE_EVENT')}
            onConfirm={() => {
                onConfirm({ scope, notifyGuests: asksNotify && notifyGuests });
                dialogRef.current?.close();
            }}
            onClose={onClose}
        >
            <div className="flex flex-col gap-3">
                {asksScope ? (
                    <div role="radiogroup" aria-label={t('CALENDARS.SCOPE_LABEL')} className="flex flex-col">
                        {SCOPES.map(option => (
                            <label key={option} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-n-slate-12 md:min-h-9">
                                <input type="radio" name="event-scope" checked={scope === option} className="size-4 accent-n-brand" onChange={() => setScope(option)} />
                                {t(`CALENDARS.SCOPE_${option.toUpperCase()}`)}
                            </label>
                        ))}
                    </div>
                ) : null}
                {asksNotify ? <Switch value={notifyGuests} label={t('CALENDARS.NOTIFY_GUESTS')} onChange={setNotifyGuests} /> : null}
            </div>
        </Dialog>
    );
}
