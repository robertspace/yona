import { useEffect, useRef, useState } from 'react';
import { addDays, addHours, format, startOfDay } from 'date-fns';

import Button from 'dashboard/components-next/button/Button';
import Checkbox from 'dashboard/components-next/checkbox/Checkbox';
import Dialog from 'dashboard/components-next/dialog/Dialog';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import Icon from 'dashboard/components-next/icon/Icon';
import Input from 'dashboard/components-next/input/Input';
import SelectInput from 'dashboard/components-next/select/Select';
import Switch from 'dashboard/components-next/switch/Switch';
import TagInput from 'dashboard/components-next/taginput/TagInput';
import TextArea from 'dashboard/components-next/textarea/TextArea';
import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../i18n';
import {
    announceCalendarEventsChanged,
    calendarWriteErrorKey,
    createCalendarEvent,
    deleteCalendarEvent,
    fetchCalendarEvent,
    updateCalendarEvent,
} from './calendarAccountsApi';
import type { CalendarEventChanges, CalendarEventDetail, ConnectedCalendar } from './calendarAccountsApi';
import CalendarSelect, { YONA_CALENDAR_VALUE } from './CalendarSelect';
import EventSaveOptionsDialog from './EventSaveOptionsDialog';
import type { EventSaveOptions } from './EventSaveOptionsDialog';
import NoteDateTimeField from './NoteDateTimeField';
import { FREQUENCIES, defaultUntil, frequencyLabel, fromRecurrence, toRecurrence } from './recurrence';
import type { RepeatRule } from './recurrence';

const DATETIME_INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm";
const DATE_INPUT_FORMAT = 'yyyy-MM-dd';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_TITLE_LENGTH = 1024;
const REMINDER_CHOICES = ['default', 'none', '10', '30', '60', '1440'] as const;
type ReminderChoice = (typeof REMINDER_CHOICES)[number];
const REPEAT_PRESETS = ['none', 'DAILY', 'WEEKLY', 'WEEKDAYS', 'MONTHLY', 'YEARLY', 'custom'] as const;
type RepeatPreset = (typeof REPEAT_PRESETS)[number] | 'keep';

const toInputValue = (at: Date, allDay: boolean) => format(at, allDay ? DATE_INPUT_FORMAT : DATETIME_INPUT_FORMAT);
const parseInput = (value: string, allDay: boolean) => new Date(allDay ? `${value}T00:00` : value);

export type EventDialogTarget = { kind: 'new'; calendarId: number; startsAt: Date; allDay: boolean; title?: string } | { kind: 'edit'; eventId: number };

/** Nội dung đang soạn khi người dùng đổi nơi lưu sang ghi chú Yona: hộp ghi chú mở lại với chừng đó. */
export interface SwitchToNoteDraft {
    content: string;
    dueAt: Date;
    allDay: boolean;
}

function reminderChoiceOf(reminders: CalendarEventDetail['reminders'] | undefined): ReminderChoice {
    if (!reminders || reminders.use_default) return 'default';
    const minutes = String(reminders.minutes[0] ?? '');

    return (REMINDER_CHOICES as readonly string[]).includes(minutes) ? (minutes as ReminderChoice) : reminders.minutes.length === 0 ? 'none' : 'default';
}

function presetOf(rule: RepeatRule | null | 'custom'): RepeatPreset {
    if (rule === null) return 'none';
    if (rule === 'custom') return 'keep';
    if (rule.weekdaysOnly) return 'WEEKDAYS';
    if (rule.interval === 1 && rule.end.kind === 'never') return rule.frequency;

    return 'custom';
}

function EventColorPicker({ colors, value, onChange }: { colors: string[]; value: string | null; onChange: (color: string | null) => void }) {
    if (colors.length === 0) return null;
    const swatch = 'grid size-8 shrink-0 place-content-center rounded-full outline-offset-2 transition-transform hover:scale-110 max-md:size-9';
    const outline = (selected: boolean) => (selected ? 'outline outline-2 outline-n-brand' : '');

    return (
        <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-n-slate-12">{t('NOTEBOOK.COLOR')}</span>
            <div role="radiogroup" aria-label={t('NOTEBOOK.COLOR')} className="flex flex-wrap gap-2">
                <button
                    type="button"
                    role="radio"
                    aria-checked={value === null}
                    aria-label={t('CALENDARS.CALENDAR_COLOR')}
                    title={t('CALENDARS.CALENDAR_COLOR')}
                    className={`${swatch} border border-dashed border-n-slate-8 bg-n-surface-panel text-n-slate-11 ${outline(value === null)}`}
                    onClick={() => onChange(null)}
                >
                    <Icon icon="i-lucide-calendar" className="size-4" />
                </button>
                {colors.map(color => (
                    <button
                        key={color}
                        type="button"
                        role="radio"
                        aria-checked={value === color}
                        aria-label={color}
                        className={`${swatch} ${outline(value === color)}`}
                        style={{ backgroundColor: color }}
                        onClick={() => onChange(color)}
                    >
                        {value === color ? <Icon icon="i-lucide-check" className="size-4 text-white" /> : null}
                    </button>
                ))}
            </div>
        </div>
    );
}

// Hộp tạo/sửa sự kiện của lịch ngoài: nơi lưu, tiêu đề, giờ, lặp lại, địa điểm, phòng họp, khách, nhắc, màu, mô tả.
// Sự kiện lặp hoặc có khách thì hỏi phạm vi và có gửi email cho khách trước khi lưu/xoá.
export default function EventDialog({
    accountId,
    target,
    calendars,
    eventColorsOf,
    onSwitchToNote,
    onClose,
}: {
    accountId: number;
    target: EventDialogTarget;
    calendars: ConnectedCalendar[];
    eventColorsOf: (calendar: ConnectedCalendar | undefined) => string[];
    onSwitchToNote?: (draft: SwitchToNoteDraft) => void;
    onClose: () => void;
}) {
    const dialogRef = useRef<DialogHandle>(null);
    const [existing, setExisting] = useState<CalendarEventDetail | null>(null);
    const [loaded, setLoaded] = useState(target.kind === 'new');
    const initialStart = target.kind === 'new' ? target.startsAt : new Date();
    const initialAllDay = target.kind === 'new' ? target.allDay : false;

    const [calendarId, setCalendarId] = useState(target.kind === 'new' ? target.calendarId : 0);
    const [title, setTitle] = useState(target.kind === 'new' ? (target.title ?? '') : '');
    const [allDay, setAllDay] = useState(initialAllDay);
    const [startValue, setStartValue] = useState(toInputValue(initialStart, initialAllDay));
    const [endValue, setEndValue] = useState(toInputValue(initialAllDay ? initialStart : addHours(initialStart, 1), initialAllDay));
    const [location, setLocation] = useState('');
    const [description, setDescription] = useState('');
    const [color, setColor] = useState<string | null>(null);
    const [guests, setGuests] = useState<string[]>([]);
    const [reminder, setReminder] = useState<ReminderChoice>('default');
    const [repeatPreset, setRepeatPreset] = useState<RepeatPreset>('none');
    const [customRule, setCustomRule] = useState<RepeatRule>({ frequency: 'WEEKLY', interval: 1, weekdaysOnly: false, end: { kind: 'never' } });
    const [repeatTouched, setRepeatTouched] = useState(false);
    const [withMeeting, setWithMeeting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [pending, setPending] = useState<{ action: 'save' | 'delete' } | null>(null);

    const calendar = calendars.find(candidate => candidate.id === calendarId);
    const isRecurring = Boolean(existing?.recurring);

    useEffect(() => {
        dialogRef.current?.open();
        if (target.kind !== 'edit') return;
        fetchCalendarEvent(accountId, target.eventId)
            .then(event => {
                const start = new Date(event.starts_at);
                const end = event.all_day ? addDays(new Date(event.ends_at), -1) : new Date(event.ends_at);
                setExisting(event);
                setCalendarId(event.calendar_id);
                setTitle(event.title);
                setAllDay(event.all_day);
                setStartValue(toInputValue(start, event.all_day));
                setEndValue(toInputValue(end, event.all_day));
                setLocation(event.location ?? '');
                setDescription(event.description ?? '');
                setColor(event.color);
                setGuests(event.attendees.filter(attendee => !attendee.self).map(attendee => attendee.email));
                setReminder(reminderChoiceOf(event.reminders));
                const rule = fromRecurrence(event.recurrence);
                setRepeatPreset(presetOf(rule));
                if (rule && rule !== 'custom') setCustomRule(rule);
                setWithMeeting(Boolean(event.conference_url));
                setLoaded(true);
            })
            .catch(error => {
                useAlert(t(calendarWriteErrorKey(error)));
                dialogRef.current?.close();
            });
        // Chỉ nạp một lần khi mở hộp.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const start = parseInput(startValue, allDay);
    const end = parseInput(endValue, allDay);
    const isRangeReversed = end < start;

    const toggleAllDay = () => {
        const next = !allDay;
        setAllDay(next);
        setStartValue(toInputValue(start, next));
        setEndValue(toInputValue(next ? start : addHours(start, 1), next));
    };

    // Dời giờ bắt đầu thì giờ kết thúc dời theo, giữ nguyên thời lượng.
    const changeStart = (value: string) => {
        const duration = end.getTime() - start.getTime();
        const next = parseInput(value, allDay);
        setStartValue(value);
        if (!Number.isNaN(next.getTime())) setEndValue(toInputValue(new Date(next.getTime() + Math.max(0, duration)), allDay));
    };

    const repeatRule = (): RepeatRule | null => {
        if (repeatPreset === 'none' || repeatPreset === 'keep') return null;
        if (repeatPreset === 'custom') return customRule;
        if (repeatPreset === 'WEEKDAYS') return { frequency: 'WEEKLY', interval: 1, weekdaysOnly: true, end: { kind: 'never' } };

        return { frequency: repeatPreset, interval: 1, weekdaysOnly: false, end: { kind: 'never' } };
    };

    const changes = (): CalendarEventChanges => ({
        calendar_id: calendarId,
        title: title.trim(),
        description: description.trim() || null,
        location: location.trim() || null,
        starts_at: (allDay ? startOfDay(start) : start).toISOString(),
        ends_at: (allDay ? addDays(startOfDay(end), 1) : end).toISOString(),
        all_day: allDay,
        color,
        attendees: guests,
        reminders: reminder === 'default' ? { use_default: true, minutes: [] } : { use_default: false, minutes: reminder === 'none' ? [] : [Number(reminder)] },
        ...(target.kind === 'new' || repeatTouched ? { recurrence: toRecurrence(repeatRule()) } : {}),
        ...(target.kind === 'new' ? (withMeeting ? { with_meeting: true } : {}) : { with_meeting: withMeeting }),
        notify_guests: false,
    });

    const submit = async (options: EventSaveOptions) => {
        setSaving(true);
        try {
            const payload = { ...changes(), notify_guests: options.notifyGuests, scope: options.scope };
            if (existing) await updateCalendarEvent(accountId, existing.id, payload);
            else await createCalendarEvent(accountId, payload);
            announceCalendarEventsChanged();
            useAlert(t('CALENDARS.EVENT_SAVED'));
            dialogRef.current?.close();
        } catch (error) {
            useAlert(t(calendarWriteErrorKey(error)));
            if (calendarWriteErrorKey(error) === 'CALENDARS.ERROR_CONFLICT') announceCalendarEventsChanged();
        } finally {
            setSaving(false);
        }
    };

    const remove = async (options: EventSaveOptions) => {
        if (!existing) return;
        try {
            await deleteCalendarEvent(accountId, existing.id, options.scope, options.notifyGuests);
            announceCalendarEventsChanged();
            useAlert(t('CALENDARS.EVENT_DELETED'));
            dialogRef.current?.close();
        } catch (error) {
            useAlert(t(calendarWriteErrorKey(error)));
        }
    };

    const askThen = (action: 'save' | 'delete') => {
        if (isRecurring || guests.length > 0) setPending({ action });
        else if (action === 'save') void submit({ scope: 'this', notifyGuests: false });
        else void remove({ scope: 'this', notifyGuests: false });
    };

    const changeCalendar = (value: string) => {
        if (value === YONA_CALENDAR_VALUE) {
            dialogRef.current?.close();
            onSwitchToNote?.({ content: title, dueAt: start, allDay });

            return;
        }
        setCalendarId(Number(value));
    };

    const addGuest = (email: string) => {
        const trimmed = email.trim().toLowerCase();
        if (!EMAIL_PATTERN.test(trimmed)) {
            useAlert(t('CALENDARS.INVALID_EMAIL', { email: trimmed }));

            return;
        }
        if (!guests.includes(trimmed)) setGuests([...guests, trimmed]);
    };

    const repeatOptions = [
        ...(repeatPreset === 'keep' ? [{ value: 'keep', label: t('CALENDARS.REPEAT_KEEP') }] : []),
        ...REPEAT_PRESETS.map(preset => ({ value: preset, label: t(`CALENDARS.REPEAT_${preset.toUpperCase()}`) })),
    ];
    const reminderOptions = REMINDER_CHOICES.map(choice => ({ value: choice, label: t(`CALENDARS.REMINDER_${choice.toUpperCase()}`) }));

    return (
        <>
            <Dialog
                ref={dialogRef}
                title={t(existing ? 'CALENDARS.EDIT_EVENT_TITLE' : 'CALENDARS.NEW_EVENT_TITLE')}
                width="md"
                showCloseButton
                overflowYAuto
                confirmButtonLabel={t('CALENDARS.SAVE_EVENT')}
                disableConfirmButton={!loaded || isRangeReversed || !calendar}
                isLoading={saving}
                onConfirm={() => askThen('save')}
                onClose={onClose}
            >
                {loaded ? (
                    <div className="flex flex-col gap-4">
                        <CalendarSelect value={String(calendarId)} calendars={calendars} includeYona={target.kind === 'new' && Boolean(onSwitchToNote)} onChange={changeCalendar} />

                        <Input value={title} maxLength={MAX_TITLE_LENGTH} placeholder={t('CALENDARS.TITLE_PLACEHOLDER')} aria-label={t('CALENDARS.TITLE_PLACEHOLDER')} autoFocus onChange={event => setTitle(event.target.value)} />

                        <div className="flex flex-col gap-2">
                            <span className="text-sm font-medium text-n-slate-12">{t('NOTEBOOK.STARTS')}</span>
                            <NoteDateTimeField label={t('NOTEBOOK.STARTS')} value={startValue} allDay={allDay} onChange={changeStart} />
                            <span className="text-sm font-medium text-n-slate-12">{t('NOTEBOOK.ENDS')}</span>
                            <NoteDateTimeField label={t('NOTEBOOK.ENDS')} value={endValue} allDay={allDay} onChange={setEndValue} />
                            {isRangeReversed ? <p className="mb-0 text-xs text-n-ruby-11">{t('NOTEBOOK.RANGE_REVERSED')}</p> : null}
                            <label className="flex min-h-11 items-center gap-2 text-sm text-n-slate-12">
                                <Checkbox checked={allDay} onChange={toggleAllDay} />
                                {t('NOTEBOOK.ALL_DAY')}
                            </label>
                        </div>

                        <div className="flex flex-col gap-2">
                                <span className="text-sm font-medium text-n-slate-12">{t('CALENDARS.REPEAT')}</span>
                                <SelectInput
                                    value={repeatPreset}
                                    options={repeatOptions}
                                    className="w-full [&>select]:w-full"
                                    aria-label={t('CALENDARS.REPEAT')}
                                    onChange={value => {
                                        setRepeatPreset(value as RepeatPreset);
                                        setRepeatTouched(true);
                                    }}
                                />
                                {repeatPreset === 'custom' ? (
                                    <div className="flex flex-wrap items-center gap-2 text-sm text-n-slate-12">
                                        {t('CALENDARS.REPEAT_EVERY')}
                                        <Input
                                            type="number"
                                            min={1}
                                            max={99}
                                            value={String(customRule.interval)}
                                            className="!w-16"
                                            aria-label={t('CALENDARS.REPEAT_INTERVAL')}
                                            onChange={event => setCustomRule({ ...customRule, interval: Math.max(1, Number(event.target.value) || 1) })}
                                        />
                                        <SelectInput
                                            value={customRule.frequency}
                                            options={FREQUENCIES.map(frequency => ({ value: frequency, label: frequencyLabel(frequency) }))}
                                            aria-label={t('CALENDARS.REPEAT_UNIT')}
                                            onChange={value => setCustomRule({ ...customRule, frequency: value as RepeatRule['frequency'] })}
                                        />
                                        <SelectInput
                                            value={customRule.end.kind}
                                            options={['never', 'until', 'count'].map(kind => ({ value: kind, label: t(`CALENDARS.REPEAT_END_${kind.toUpperCase()}`) }))}
                                            aria-label={t('CALENDARS.REPEAT_END')}
                                            onChange={kind =>
                                                setCustomRule({
                                                    ...customRule,
                                                    end: kind === 'until' ? { kind, date: defaultUntil(start) } : kind === 'count' ? { kind, count: 10 } : { kind: 'never' },
                                                })
                                            }
                                        />
                                        {customRule.end.kind === 'until' ? (
                                            <Input type="date" value={customRule.end.date} aria-label={t('CALENDARS.REPEAT_END_UNTIL')} className="!w-40" onChange={event => setCustomRule({ ...customRule, end: { kind: 'until', date: event.target.value } })} />
                                        ) : null}
                                        {customRule.end.kind === 'count' ? (
                                            <Input
                                                type="number"
                                                min={1}
                                                max={730}
                                                value={String(customRule.end.count)}
                                                className="!w-20"
                                                aria-label={t('CALENDARS.REPEAT_END_COUNT')}
                                                onChange={event => setCustomRule({ ...customRule, end: { kind: 'count', count: Math.max(1, Number(event.target.value) || 1) } })}
                                            />
                                        ) : null}
                                    </div>
                                ) : null}
                        </div>

                        <Input value={location} maxLength={255} placeholder={t('CALENDARS.LOCATION_PLACEHOLDER')} aria-label={t('CALENDARS.LOCATION_PLACEHOLDER')} onChange={event => setLocation(event.target.value)} />

                        <div className="flex flex-col gap-1">
                            <Switch value={withMeeting} label={t('CALENDARS.ADD_MEETING')} onChange={setWithMeeting} />
                            {existing?.conference_url && withMeeting ? (
                                <a href={existing.conference_url} target="_blank" rel="noopener noreferrer" className="break-all text-xs text-n-blue-11">
                                    {existing.conference_url}
                                </a>
                            ) : null}
                        </div>

                        <div className="flex flex-col gap-2">
                            <span className="text-sm font-medium text-n-slate-12">{t('CALENDARS.GUESTS_LABEL')}</span>
                            <TagInput value={guests} allowCreate showDropdown={false} placeholder={t('CALENDARS.GUESTS_PLACEHOLDER')} onCreate={addGuest} onRemove={index => setGuests(guests.filter((_, position) => position !== index))} />
                        </div>

                        <div className="flex flex-col gap-2">
                            <span className="text-sm font-medium text-n-slate-12">{t('CALENDARS.REMINDER')}</span>
                            <SelectInput value={reminder} options={reminderOptions} className="w-full [&>select]:w-full" aria-label={t('CALENDARS.REMINDER')} onChange={value => setReminder(value as ReminderChoice)} />
                        </div>

                        <EventColorPicker colors={eventColorsOf(calendar)} value={color} onChange={setColor} />

                        <TextArea value={description} onChange={setDescription} placeholder={t('CALENDARS.DESCRIPTION_PLACEHOLDER')} maxLength={8000} autoHeight minHeight="4rem" maxHeight="12rem" />

                        {existing ? (
                            <Button type="button" sm ruby link icon="i-lucide-trash-2" label={t('CALENDARS.DELETE_EVENT')} className="self-start" onClick={() => askThen('delete')} />
                        ) : null}
                    </div>
                ) : (
                    <div className="flex min-h-40 items-center justify-center text-sm text-n-slate-11">{t('CALENDARS.LOADING_EVENT')}</div>
                )}
            </Dialog>

            {pending ? (
                <EventSaveOptionsDialog
                    action={pending.action}
                    asksScope={isRecurring}
                    asksNotify={guests.length > 0}
                    onConfirm={options => void (pending.action === 'save' ? submit(options) : remove(options))}
                    onClose={() => setPending(null)}
                />
            ) : null}
        </>
    );
}
