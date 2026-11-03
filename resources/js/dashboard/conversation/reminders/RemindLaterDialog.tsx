import { useEffect, useMemo, useRef, useState } from 'react';
import { addHours, format, startOfMinute } from 'date-fns';

import Button from 'dashboard/components-next/button/Button';
import Dialog from 'dashboard/components-next/dialog/Dialog';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import Icon from 'dashboard/components-next/icon/Icon';
import { t } from '../../../i18n';
import type { Conversation } from '../types';
import { isReminderSet, useReminderActions } from './conversationReminders';
import { reminderPresets, reminderTimeLabel } from './reminderTime';

const DATETIME_INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm";

const PRESET_ICONS: Record<string, string> = {
    in_an_hour: 'i-lucide-clock-1',
    in_three_hours: 'i-lucide-clock-3',
    this_evening: 'i-lucide-moon',
    this_morning: 'i-lucide-sunrise',
    tomorrow: 'i-lucide-sunrise',
    weekend: 'i-lucide-sofa',
    next_week: 'i-lucide-calendar-arrow-up',
};

// Hẹn "Nhắc tôi sau" cho một hội thoại: mốc nhanh hiện kèm giờ cụ thể, hoặc tự chọn ngày giờ.
// Đang hẹn thì hiện giờ đã hẹn và nút bỏ hẹn.
export default function RemindLaterDialog({
    conversation,
    onClose,
}: {
    conversation: Pick<Conversation, 'id' | 'status' | 'snoozed_until'> & { meta?: Conversation['meta'] };
    onClose: () => void;
}) {
    const dialogRef = useRef<DialogHandle>(null);
    const { remindAt, cancelReminder } = useReminderActions();
    const presets = useMemo(() => reminderPresets(), []);
    const [customValue, setCustomValue] = useState(() => format(startOfMinute(addHours(new Date(), 2)), DATETIME_INPUT_FORMAT));
    const [customError, setCustomError] = useState('');
    const hasReminder = isReminderSet(conversation);

    useEffect(() => {
        dialogRef.current?.open();
    }, []);

    const choose = (at: Date) => {
        dialogRef.current?.close();
        void remindAt(conversation.id, at);
    };

    // Nút "Hẹn" và phím Enter trong ô ngày giờ đi qua form của Dialog (onConfirm).
    const submitCustom = () => {
        const at = new Date(customValue);
        if (Number.isNaN(at.getTime()) || at <= new Date()) {
            setCustomError(t('CHAT_LIST.REMINDERS.CUSTOM_PAST'));
            return;
        }
        choose(at);
    };

    const cancel = () => {
        dialogRef.current?.close();
        void cancelReminder(conversation.id);
    };

    const contactName = conversation.meta?.sender?.name ?? '';

    return (
        <Dialog
            ref={dialogRef}
            title={t('CHAT_LIST.REMINDERS.DIALOG_TITLE')}
            description={contactName ? t('CHAT_LIST.REMINDERS.DIALOG_DESCRIPTION', { name: contactName }) : undefined}
            width="md"
            showConfirmButton={false}
            onConfirm={submitCustom}
            onClose={onClose}
        >
            <div className="flex flex-col gap-3">
                {hasReminder && conversation.snoozed_until ? (
                    <div className="flex items-center gap-2 rounded-lg bg-n-amber-3 px-3 py-2">
                        <Icon icon="i-lucide-alarm-clock" className="size-4 shrink-0 text-n-amber-11" />
                        <span className="flex-1 min-w-0 text-sm text-n-slate-12">
                            {t('CHAT_LIST.REMINDERS.CURRENT', { time: reminderTimeLabel(conversation.snoozed_until) })}
                        </span>
                        <Button type="button" xs faded slate label={t('CHAT_LIST.REMINDERS.CANCEL')} onClick={cancel} />
                    </div>
                ) : null}
                <ul className="flex flex-col gap-0.5 p-0 m-0 list-none" data-reminder-presets>
                    {presets.map(preset => (
                        <li key={preset.key}>
                            <button
                                type="button"
                                className="flex items-center gap-3 w-full min-h-11 px-3 rounded-lg text-start text-sm text-n-slate-12 hover:bg-n-alpha-2 active:scale-[0.99]"
                                onClick={() => choose(preset.at)}
                            >
                                <Icon icon={PRESET_ICONS[preset.key]} className="size-4 shrink-0 text-n-slate-11" />
                                <span className="flex-1 min-w-0 truncate">{t(`CHAT_LIST.REMINDERS.PRESETS.${preset.key.toUpperCase()}`)}</span>
                                <span className="shrink-0 text-xs tabular-nums text-n-slate-11">{reminderTimeLabel(preset.at)}</span>
                            </button>
                        </li>
                    ))}
                </ul>
                <div className="flex flex-col gap-1 border-t border-n-weak pt-3">
                    <label htmlFor="remind-later-custom" className="text-sm font-medium text-n-slate-12">
                        {t('CHAT_LIST.REMINDERS.CUSTOM')}
                    </label>
                    <div className="flex items-center gap-2">
                        <input
                            id="remind-later-custom"
                            type="datetime-local"
                            value={customValue}
                            className="flex-1 min-w-0 !mb-0 h-10 max-md:h-11 rounded-lg border border-n-weak bg-n-alpha-black2 px-3 text-sm text-n-slate-12"
                            onChange={event => {
                                setCustomValue(event.target.value);
                                setCustomError('');
                            }}
                        />
                        <Button type="submit" color="blue" label={t('CHAT_LIST.REMINDERS.CUSTOM_SUBMIT')} className="shrink-0 max-md:!h-11" />
                    </div>
                    {customError ? <p className="mb-0 text-xs text-n-ruby-11">{customError}</p> : null}
                </div>
            </div>
        </Dialog>
    );
}
