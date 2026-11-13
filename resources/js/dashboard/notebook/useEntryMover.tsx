import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { addDays, addMinutes } from 'date-fns';

import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../i18n';
import { announceNotesChanged, updateNote } from './api';
import { announceCalendarEventsChanged, calendarWriteErrorKey, updateCalendarEvent } from './calendarAccountsApi';
import type { CalendarEvent, CalendarEventChanges } from './calendarAccountsApi';
import type { CalendarEntry } from './calendarEntry';
import EventSaveOptionsDialog from './EventSaveOptionsDialog';
import type { EventSaveOptions } from './EventSaveOptionsDialog';
import type { DragDelta } from './useEntryDrag';

const shift = (iso: string, delta: DragDelta) => addMinutes(addDays(new Date(iso), delta.days), delta.minutes).toISOString();

// Mục kéo được: ghi chú có ngày, sự kiện mình được sửa.
export const isDraggable = (entry: CalendarEntry) => Boolean(entry.due_at) && (entry.kind === 'note' || entry.event.editable);

// Đổi thời lượng được khi mục là một khoảng (ghi chú có giờ bắt đầu, sự kiện có giờ) chứ không phải một mốc.
export const isResizable = (entry: CalendarEntry) => isDraggable(entry) && !entry.all_day && (entry.kind === 'event' || Boolean(entry.starts_at));

// Bản soạn giữ nguyên mọi thứ của sự kiện, chỉ dời giờ: kéo-thả không đụng tới lặp lại hay phòng họp.
function movedEventChanges(event: CalendarEvent, delta: DragDelta): CalendarEventChanges {
    return {
        calendar_id: event.calendar_id,
        title: event.title,
        description: event.description,
        location: event.location,
        starts_at: delta.resize ? event.starts_at : shift(event.starts_at, delta),
        ends_at: shift(event.ends_at, delta),
        all_day: event.all_day,
        color: event.color,
        attendees: event.attendees.filter(attendee => !attendee.self).map(attendee => attendee.email),
        reminders: event.reminders,
        notify_guests: false,
    };
}

/**
 * Lưu một lần kéo-thả trên lịch. Ghi chú lưu ngay; sự kiện lặp hoặc có khách thì hỏi phạm vi và có
 * gửi email trước. Trả về false khi không lưu (huỷ, lỗi) để mục về chỗ cũ.
 */
export default function useEntryMover(accountId: number): { moveEntry: (entry: CalendarEntry, delta: DragDelta) => Promise<boolean>; dialog: ReactNode } {
    const [pending, setPending] = useState<{ event: CalendarEvent; delta: DragDelta; settle: (saved: boolean) => void } | null>(null);

    const saveEvent = useCallback(
        async (event: CalendarEvent, delta: DragDelta, options: EventSaveOptions) => {
            try {
                await updateCalendarEvent(accountId, event.id, { ...movedEventChanges(event, delta), scope: options.scope, notify_guests: options.notifyGuests });
                announceCalendarEventsChanged();

                return true;
            } catch (error) {
                useAlert(t(calendarWriteErrorKey(error)));

                return false;
            }
        },
        [accountId],
    );

    const moveEntry = useCallback(
        async (entry: CalendarEntry, delta: DragDelta): Promise<boolean> => {
            if (entry.kind === 'note') {
                const note = entry.note;
                if (delta.resize && note.starts_at && new Date(shift(note.due_at!, delta)) <= new Date(note.starts_at)) return false;
                try {
                    await updateNote(accountId, note.id, {
                        starts_at: note.starts_at && !delta.resize ? shift(note.starts_at, delta) : note.starts_at,
                        due_at: shift(note.due_at!, delta),
                    });
                    announceNotesChanged();

                    return true;
                } catch {
                    useAlert(t('NOTEBOOK.SAVE_FAILED'));

                    return false;
                }
            }

            const event = entry.event;
            if (delta.resize && new Date(shift(event.ends_at, delta)) <= new Date(event.starts_at)) return false;
            const hasGuests = event.attendees.some(attendee => !attendee.self);
            if (!event.recurring && !hasGuests) return saveEvent(event, delta, { scope: 'this', notifyGuests: false });

            return new Promise<boolean>(settle => setPending({ event, delta, settle }));
        },
        [accountId, saveEvent],
    );

    const dialog = pending ? (
        <EventSaveOptionsDialog
            action="save"
            asksScope={pending.event.recurring}
            asksNotify={pending.event.attendees.some(attendee => !attendee.self)}
            onConfirm={options => {
                const { event, delta, settle } = pending;
                setPending(null);
                void saveEvent(event, delta, options).then(settle);
            }}
            onClose={() =>
                setPending(current => {
                    current?.settle(false);

                    return null;
                })
            }
        />
    ) : null;

    return { moveEntry, dialog };
}
