import { useEffect, useState } from 'react';

import { t } from '../../i18n';
import { searchCalendar } from './calendarAccountsApi';
import type { ConnectedCalendar } from './calendarAccountsApi';
import { eventEntry, noteEntry } from './calendarEntry';
import type { CalendarEntry } from './calendarEntry';
import { WRAPPING_TEXT } from './EntryChip';
import { entryStart, entryWhen } from './notebookCalendar';

const SEARCH_DELAY_MS = 300;

// Kết quả có thể nằm ở năm khác: khi đó ghi kèm năm cho khỏi nhầm.
function whenOf(entry: CalendarEntry): string {
    if (!entry.due_at) return t('NOTEBOOK.UNDATED');
    const year = entryStart(entry).getFullYear();

    return year === new Date().getFullYear() ? entryWhen(entry) : `${entryWhen(entry)} · ${year}`;
}

// Gần hôm nay nhất trước, mục chưa có ngày xếp cuối.
const distanceFromNow = (entry: CalendarEntry) => (entry.due_at ? Math.abs(entryStart(entry).getTime() - Date.now()) : Number.POSITIVE_INFINITY);

/** Kết quả ô tìm của trang Lịch: ghi chú và sự kiện; bấm một mục là mở ngày của nó. */
export default function CalendarSearchResults({
    accountId,
    text,
    calendars,
    onPick,
}: {
    accountId: number;
    text: string;
    calendars: ConnectedCalendar[];
    onPick: (entry: CalendarEntry) => void;
}) {
    const [results, setResults] = useState<CalendarEntry[] | null>(null);

    useEffect(() => {
        setResults(null);
        const calendarsById = new Map(calendars.map(calendar => [calendar.id, calendar]));
        const timer = window.setTimeout(() => {
            searchCalendar(accountId, text)
                .then(({ notes, events }) => {
                    const eventEntries = events.flatMap(event => {
                        const calendar = calendarsById.get(event.calendar_id);

                        return calendar ? [eventEntry(event, calendar)] : [];
                    });
                    setResults([...notes.map(noteEntry), ...eventEntries].sort((first, second) => distanceFromNow(first) - distanceFromNow(second)));
                })
                .catch(() => setResults([]));
        }, SEARCH_DELAY_MS);

        return () => window.clearTimeout(timer);
        // Lịch đổi màu/tên không cần tìm lại.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [accountId, text]);

    return (
        <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-1 px-2 pb-6 md:px-6">
                {results === null ? <p className="m-0 px-2 py-6 text-center text-sm text-n-slate-11">{t('CALENDARS.SEARCHING')}</p> : null}
                {results?.length === 0 ? <p className="m-0 px-2 py-6 text-center text-sm text-n-slate-11">{t('CALENDARS.SEARCH_EMPTY', { text })}</p> : null}
                <ul className="m-0 flex list-none flex-col p-0">
                    {results?.map(entry => (
                        <li key={entry.key}>
                            <button type="button" className="flex min-h-11 w-full items-start gap-3 rounded-lg px-2 py-2 text-start hover:bg-n-surface-hover" onClick={() => onPick(entry)}>
                                <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${entry.tone.dot.className}`} style={entry.tone.dot.style} />
                                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                    <span className={`text-sm text-n-slate-12 ${WRAPPING_TEXT}`}>{entry.title || t('CALENDARS.UNTITLED')}</span>
                                    <span className={`text-xs text-n-slate-11 ${WRAPPING_TEXT}`}>
                                        {[whenOf(entry), entry.kind === 'event' ? entry.calendar.name : t('CALENDARS.YONA_CALENDAR')].join(' · ')}
                                    </span>
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
