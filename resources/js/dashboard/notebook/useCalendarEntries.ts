import { useCallback, useEffect, useMemo, useState } from 'react';

import { useRealtimeEvent } from 'dashboard/realtime/hooks';
import { fetchNotesBetween, fetchUndatedNotes, onNotesChanged } from './api';
import type { NotebookNote } from './api';
import { fetchCalendarEventsBetween, onCalendarEventsChanged } from './calendarAccountsApi';
import type { CalendarEvent, ConnectedCalendar } from './calendarAccountsApi';
import { eventEntry, noteEntry } from './calendarEntry';
import type { CalendarEntry } from './calendarEntry';
import { dayKey, viewRange, visibleDays } from './notebookCalendar';
import type { NotebookView } from './notebookCalendar';

const CALENDAR_EVENTS_CHANGED = 'calendar_events.changed';

/**
 * Mọi mục của khoảng ngày đang xem: ghi chú Yona (nếu đang hiện) và sự kiện của các lịch đã nối đang hiện.
 * Nạp lại khi khoảng ngày đổi, khi ghi chú đổi ở bất kỳ đâu, khi bật/tắt lịch, và khi máy chủ báo lịch ngoài vừa đồng bộ.
 */
export default function useCalendarEntries({
    accountId,
    view,
    anchor,
    calendars,
    notesVisible,
}: {
    accountId: number;
    view: NotebookView;
    anchor: Date;
    calendars: ConnectedCalendar[];
    notesVisible: boolean;
}): { dated: CalendarEntry[]; undated: CalendarEntry[] } {
    const [datedNotes, setDatedNotes] = useState<NotebookNote[]>([]);
    const [undatedNotes, setUndatedNotes] = useState<NotebookNote[]>([]);
    const [events, setEvents] = useState<CalendarEvent[]>([]);
    const rangeView = view === 'list' ? 'month' : view;
    // Chỉ nạp lại khi khoảng ngày đổi, không phải mỗi lần chọn một ngày trong cùng khoảng.
    const rangeKey = `${rangeView}:${dayKey(visibleDays(rangeView, anchor)[0])}`;
    const visibleCalendarIds = calendars.filter(calendar => calendar.is_visible).map(calendar => calendar.id).join(',');

    const reloadNotes = useCallback(() => {
        const { from, to } = viewRange(rangeView, anchor);
        fetchNotesBetween(accountId, from, to).then(setDatedNotes).catch(() => setDatedNotes([]));
        fetchUndatedNotes(accountId).then(setUndatedNotes).catch(() => setUndatedNotes([]));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountId, rangeKey]);

    const reloadEvents = useCallback(() => {
        if (visibleCalendarIds === '') {
            setEvents([]);

            return;
        }
        const { from, to } = viewRange(rangeView, anchor);
        fetchCalendarEventsBetween(accountId, from, to).then(setEvents).catch(() => setEvents([]));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountId, rangeKey, visibleCalendarIds]);

    useEffect(() => {
        reloadNotes();

        return onNotesChanged(reloadNotes);
    }, [reloadNotes]);

    useEffect(() => {
        reloadEvents();

        return onCalendarEventsChanged(reloadEvents);
    }, [reloadEvents]);
    useRealtimeEvent(CALENDAR_EVENTS_CHANGED, reloadEvents);

    return useMemo(() => {
        const calendarsById = new Map(calendars.map(calendar => [calendar.id, calendar]));
        const eventEntries = events.flatMap(event => {
            const calendar = calendarsById.get(event.calendar_id);

            return calendar?.is_visible ? [eventEntry(event, calendar)] : [];
        });

        return {
            dated: [...(notesVisible ? datedNotes.map(noteEntry) : []), ...eventEntries],
            undated: notesVisible ? undatedNotes.map(noteEntry) : [],
        };
    }, [calendars, events, datedNotes, undatedNotes, notesVisible]);
}
