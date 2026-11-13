import { useState } from 'react';

import Button from 'dashboard/components-next/button/Button';
import Icon from 'dashboard/components-next/icon/Icon';
import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../i18n';
import { announceCalendarEventsChanged, calendarWriteErrorKey, respondToCalendarEvent, setCalendarEventCompleted } from './calendarAccountsApi';
import type { CalendarEvent, CalendarEventAttendee, ConnectedCalendar, InvitationResponse } from './calendarAccountsApi';
import { eventEntry } from './calendarEntry';
import { DoneMark } from './DoneMark';
import { WRAPPING_TEXT } from './EntryChip';
import { entryWhen } from './notebookCalendar';
import { TOUCH_BUTTON, useNotebookActions } from './NotePreview';

const MAX_GUESTS_SHOWN = 8;

const RESPONSE_ICONS: Record<CalendarEventAttendee['response'], { icon: string; className: string; label: string; button: 'teal' | 'ruby' | 'amber' | 'slate' }> = {
    accepted: { icon: 'i-lucide-circle-check', className: 'text-n-teal-11', label: 'CALENDARS.RESPONSE_ACCEPTED', button: 'teal' },
    declined: { icon: 'i-lucide-circle-x', className: 'text-n-ruby-11', label: 'CALENDARS.RESPONSE_DECLINED', button: 'ruby' },
    tentative: { icon: 'i-lucide-circle-help', className: 'text-n-amber-11', label: 'CALENDARS.RESPONSE_TENTATIVE', button: 'amber' },
    needsAction: { icon: 'i-lucide-circle-dashed', className: 'text-n-slate-10', label: 'CALENDARS.RESPONSE_NEEDS_ACTION', button: 'slate' },
};

const RSVP_CHOICES: readonly InvitationResponse[] = ['accepted', 'tentative', 'declined'];

const RSVP_LABELS: Record<InvitationResponse, string> = {
    accepted: 'CALENDARS.RSVP_YES',
    tentative: 'CALENDARS.RSVP_MAYBE',
    declined: 'CALENDARS.RSVP_NO',
};

// Mô tả của lịch ngoài có thể là HTML (đậm, link): thẻ xem nhanh chỉ hiện chữ.
function plainText(html: string): string {
    const text = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n'), 'text/html').body.textContent ?? '';

    return text.trim();
}

function Pill({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-n-surface-field px-3 py-1 text-xs font-medium text-n-slate-12">
            {icon}
            <span className={WRAPPING_TEXT}>{children}</span>
        </span>
    );
}

function GuestList({ attendees }: { attendees: CalendarEventAttendee[] }) {
    const shown = attendees.slice(0, MAX_GUESTS_SHOWN);
    const hidden = attendees.length - shown.length;

    return (
        <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-n-slate-11">{t('CALENDARS.GUESTS', { count: attendees.length })}</span>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {shown.map(attendee => {
                    const response = RESPONSE_ICONS[attendee.response] ?? RESPONSE_ICONS.needsAction;

                    return (
                        <li key={attendee.email} className="flex min-w-0 items-center gap-2 text-sm text-n-slate-12">
                            <span role="img" aria-label={t(response.label)} title={t(response.label)} className="flex shrink-0">
                                <Icon icon={response.icon} className={`size-4 ${response.className}`} />
                            </span>
                            <span className={`${WRAPPING_TEXT} flex-1`}>{attendee.name || attendee.email}</span>
                            {attendee.organizer ? <span className="shrink-0 text-xs text-n-slate-11">{t('CALENDARS.ORGANIZER')}</span> : null}
                        </li>
                    );
                })}
            </ul>
            {hidden > 0 ? <span className="text-xs text-n-slate-11">{t('CALENDARS.MORE_GUESTS', { count: hidden })}</span> : null}
        </div>
    );
}

// Thẻ xem nhanh của sự kiện lịch ngoài: chấm màu + tiêu đề, mô tả, viên ngày giờ / lặp lại / lịch,
// địa điểm, khách mời kèm trả lời; có phòng họp thì nút Tham gia trải hết chân thẻ.
export default function EventPreviewCard({ event, calendar, hide }: { event: CalendarEvent; calendar: ConnectedCalendar; hide: () => void }) {
    const { accountId, editEvent } = useNotebookActions();
    const entry = eventEntry(event, calendar);
    const [responding, setResponding] = useState<InvitationResponse | null>(null);
    const [savingDone, setSavingDone] = useState(false);
    const done = Boolean(event.completed_at);

    const toggleDone = () => {
        setSavingDone(true);
        setCalendarEventCompleted(accountId, event.id, !done)
            .then(() => {
                announceCalendarEventsChanged();
                hide();
            })
            .catch(() => useAlert(t('NOTEBOOK.SAVE_FAILED')))
            .finally(() => setSavingDone(false));
    };

    const respond = (response: InvitationResponse) => {
        setResponding(response);
        respondToCalendarEvent(accountId, event.id, response)
            .then(() => {
                announceCalendarEventsChanged();
                hide();
            })
            .catch(error => useAlert(t(calendarWriteErrorKey(error))))
            .finally(() => setResponding(null));
    };
    const description = event.description ? plainText(event.description) : '';
    const declined = event.self_response === 'declined';

    return (
        <div className="flex w-[min(25rem,calc(100vw-2rem))] flex-col gap-4 p-4 max-md:w-full">
            <div className="flex items-start gap-3">
                {done ? <DoneMark className="mt-1" /> : <span aria-hidden className={`mt-2 size-2.5 shrink-0 rounded-full ${entry.tone.dot.className}`} style={entry.tone.dot.style} />}
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <p className={`m-0 whitespace-pre-wrap break-words text-base font-semibold leading-6 text-n-slate-12 ${declined ? 'line-through' : ''}`}>
                        {event.title || t('CALENDARS.UNTITLED')}
                    </p>
                    {description ? <p className="m-0 max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-sm text-n-slate-11">{description}</p> : null}
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <Pill icon={<Icon icon="i-lucide-calendar" className="size-3.5 shrink-0 text-n-slate-11" />}>{entryWhen(entry)}</Pill>
                {event.recurring ? <Pill icon={<Icon icon="i-lucide-repeat" className="size-3.5 shrink-0 text-n-slate-11" />}>{t('CALENDARS.RECURRING')}</Pill> : null}
                <Pill icon={<span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: calendar.color ?? undefined }} />}>{calendar.name}</Pill>
            </div>

            {event.location ? (
                <div className="flex items-start gap-2 text-sm text-n-slate-12">
                    <Icon icon="i-lucide-map-pin" className="mt-0.5 size-4 shrink-0 text-n-slate-11" />
                    <span className={WRAPPING_TEXT}>{event.location}</span>
                </div>
            ) : null}

            {event.attendees.length > 0 ? <GuestList attendees={event.attendees} /> : null}

            {event.can_respond ? (
                <div className="flex flex-col gap-2">
                    <span className="text-xs font-medium text-n-slate-11">{t('CALENDARS.RSVP_QUESTION')}</span>
                    <div role="radiogroup" aria-label={t('CALENDARS.RSVP_QUESTION')} className="grid grid-cols-3 gap-2">
                        {RSVP_CHOICES.map(choice => (
                            <Button
                                key={choice}
                                type="button"
                                sm
                                role="radio"
                                aria-checked={event.self_response === choice}
                                faded={event.self_response !== choice}
                                {...{ [RESPONSE_ICONS[choice].button]: true }}
                                label={t(RSVP_LABELS[choice])}
                                isLoading={responding === choice}
                                className={TOUCH_BUTTON}
                                onClick={() => respond(choice)}
                            />
                        ))}
                    </div>
                </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2 border-t border-n-weak pt-3">
                <Button
                    type="button"
                    sm
                    teal
                    faded
                    icon={done ? 'i-lucide-rotate-ccw' : 'i-lucide-check'}
                    label={t(done ? 'NOTEBOOK.UNDO_DONE' : 'NOTEBOOK.DONE_SHORT')}
                    isLoading={savingDone}
                    className={`${TOUCH_BUTTON} ${event.editable ? '' : 'col-span-2'}`}
                    onClick={toggleDone}
                />
                {event.editable ? (
                    <Button
                        type="button"
                        sm
                        blue
                        faded
                        icon="i-lucide-pencil"
                        label={t('NOTEBOOK.EDIT')}
                        className={TOUCH_BUTTON}
                        onClick={() => {
                            hide();
                            editEvent(event);
                        }}
                    />
                ) : null}
                {event.conference_url ? (
                    <Button
                        type="button"
                        sm
                        blue
                        icon="i-lucide-video"
                        label={t('CALENDARS.JOIN_MEETING')}
                        className={`col-span-2 ${TOUCH_BUTTON}`}
                        onClick={() => window.open(event.conference_url!, '_blank', 'noopener')}
                    />
                ) : null}
            </div>
        </div>
    );
}
