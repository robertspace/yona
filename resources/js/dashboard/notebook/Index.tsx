import { useEffect, useMemo, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { setHours, startOfDay } from 'date-fns';

import Dashboard from 'dashboard/Dashboard';
import BottomSheet from 'dashboard/components-next/BottomSheet';
import Button from 'dashboard/components-next/button/Button';
import Segmented from 'dashboard/components-next/segmented/Segmented';
import type { DashboardPageProps } from 'dashboard/types';
import { t } from '../../i18n';
import CalendarList, { useCalendarAccounts } from './CalendarList';
import MiniMonth from './MiniMonth';
import MonthYearPicker from './MonthYearPicker';
import type { NotebookNote } from './api';
import NoteDialog from './NoteDialog';
import { isClosingPreviewClick } from './EntryPreview';
import { NotebookActionsProvider } from './NotePreview';
import type { NoteDialogTarget } from './NoteDialog';
import EventDialog from './EventDialog';
import type { EventDialogTarget } from './EventDialog';
import type { CalendarEvent } from './calendarAccountsApi';
import NotebookAgenda from './NotebookAgenda';
import NotebookMonth from './NotebookMonth';
import NotebookGantt from './NotebookGantt';
import NotebookTimeGrid from './NotebookTimeGrid';
import { dayKey, entriesByDay, entryStart, noteSourceUrl, readNotebookLocation, stepAnchor, viewTitle, visibleDays, writeNotebookLocation } from './notebookCalendar';
import useCalendarEntries from './useCalendarEntries';
import useEntryMover from './useEntryMover';
import CalendarSearchResults from './CalendarSearchResults';
import type { CalendarEntry } from './calendarEntry';
import Input from 'dashboard/components-next/input/Input';
import type { NotebookView } from './notebookCalendar';

const STEP_LABELS: Record<NotebookView, [string, string]> = {
    month: ['NOTEBOOK.PREVIOUS_MONTH', 'NOTEBOOK.NEXT_MONTH'],
    list: ['NOTEBOOK.PREVIOUS_MONTH', 'NOTEBOOK.NEXT_MONTH'],
    week: ['NOTEBOOK.PREVIOUS_WEEK', 'NOTEBOOK.NEXT_WEEK'],
    day: ['NOTEBOOK.PREVIOUS_DAY', 'NOTEBOOK.NEXT_DAY'],
    gantt: ['NOTEBOOK.PREVIOUS_MONTH', 'NOTEBOOK.NEXT_MONTH'],
};

const NEW_NOTE_HOUR = 9;

// Hộp đang mở trên trang Lịch: ghi chú Yona hoặc sự kiện lịch ngoài (đổi nơi lưu là chuyển qua lại giữa hai hộp).
type CalendarDialog = { type: 'note'; target: NoteDialogTarget } | { type: 'event'; target: EventDialogTarget };

export default function NotebookIndex() {
    const { currentAccount } = usePage<DashboardPageProps>().props;
    const accountId = currentAccount.id;
    const [initialLocation] = useState(() => readNotebookLocation(window.location.search));
    const [view, setView] = useState<NotebookView>(initialLocation.view);
    // Ngày đang chọn: quyết định tháng/tuần/ngày đang xem và ngày mặc định của ghi chú mới.
    const [selectedDay, setSelectedDay] = useState(initialLocation.day);
    const [dialog, setDialog] = useState<CalendarDialog | null>(null);
    const [calendarListOpen, setCalendarListOpen] = useState(false);
    const calendarAccounts = useCalendarAccounts(accountId);
    const { moveEntry, dialog: moveDialog } = useEntryMover(accountId);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchText, setSearchText] = useState('');
    const entries = useCalendarEntries({
        accountId,
        view,
        anchor: selectedDay,
        calendars: calendarAccounts.calendars,
        notesVisible: calendarAccounts.notesVisible,
    });

    useEffect(() => writeNotebookLocation(view, selectedDay), [view, selectedDay]);

    const byDay = useMemo(() => entriesByDay(entries.dated), [entries.dated]);

    const goTo = (day: Date) => setSelectedDay(startOfDay(day));
    const closeSearch = () => {
        setSearchOpen(false);
        setSearchText('');
    };
    // Kết quả tìm mở đúng ngày của mục ở kiểu Ngày; ghi chú chưa có ngày thì mở hộp sửa.
    const openSearchResult = (entry: CalendarEntry) => {
        closeSearch();
        if (!entry.due_at && entry.kind === 'note') {
            openNote(entry.note);

            return;
        }
        goTo(entryStart(entry));
        setView('day');
    };
    const openDay = (day: Date) => {
        goTo(day);
        setView('day');
    };

    // Cú bấm vừa dùng để đóng thẻ xem nhanh chỉ đóng thẻ, không mở hộp tạo ghi chú.
    const createOn = (day: Date) => {
        if (isClosingPreviewClick()) return;
        setDialog({ type: 'note', target: { kind: 'new', dueAt: setHours(startOfDay(day), NEW_NOTE_HOUR), allDay: true } });
    };
    const createAt = (at: Date, allDay: boolean) => {
        if (isClosingPreviewClick()) return;
        setDialog({ type: 'note', target: { kind: 'new', dueAt: allDay ? setHours(at, NEW_NOTE_HOUR) : at, allDay } });
    };
    const openNote = (note: NotebookNote) => setDialog({ type: 'note', target: { kind: 'edit', note } });
    const openEvent = (event: CalendarEvent) => setDialog({ type: 'event', target: { kind: 'edit', eventId: event.id } });
    const openSource = (note: NotebookNote) => {
        const url = noteSourceUrl(accountId, note);
        if (url) router.visit(url);
    };

    // openNote và openSource chỉ dùng setter của state và accountId, nên chỉ cần dựng lại khi đổi account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const notebookActions = useMemo(() => ({ accountId, editNote: openNote, openSource, editEvent: openEvent, moveEntry }), [accountId, moveEntry]);

    const viewOptions = [
        { value: 'month', label: t('NOTEBOOK.VIEW_MONTH') },
        { value: 'week', label: t('NOTEBOOK.VIEW_WEEK') },
        { value: 'day', label: t('NOTEBOOK.VIEW_DAY') },
        { value: 'gantt', label: t('NOTEBOOK.VIEW_GANTT') },
        { value: 'list', label: t('NOTEBOOK.VIEW_LIST') },
    ];
    const [previousLabel, nextLabel] = STEP_LABELS[view];

    return (
        <Dashboard>
            <NotebookActionsProvider value={notebookActions}>
                <div className="flex h-full min-h-0 w-full min-w-0 flex-1 bg-n-surface-app">
                <aside className="hidden w-64 flex-none flex-col gap-5 overflow-y-auto border-e border-n-weak px-3 py-4 lg:flex">
                    <MiniMonth selected={selectedDay} onPick={goTo} compact />
                    <CalendarList state={calendarAccounts} />
                </aside>
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <header className="flex flex-none flex-wrap items-center gap-2 px-4 py-3 md:px-6">
                        <Button slate faded label={t('NOTEBOOK.TODAY')} className="max-md:hidden" onClick={() => goTo(new Date())} />
                        <Button slate ghost icon="i-lucide-chevron-left" aria-label={t(previousLabel)} title={t(previousLabel)} onClick={() => goTo(stepAnchor(view, selectedDay, -1))} />
                        <Button slate ghost icon="i-lucide-chevron-right" aria-label={t(nextLabel)} title={t(nextLabel)} onClick={() => goTo(stepAnchor(view, selectedDay, 1))} />
                        <h1 className="m-0 min-w-[13rem] flex-1 text-xl font-medium text-n-slate-12 max-md:min-w-0 max-md:text-lg">
                            <MonthYearPicker value={selectedDay} onPick={goTo}>
                                {viewTitle(view, selectedDay)}
                            </MonthYearPicker>
                        </h1>
                        <Button slate ghost icon="i-lucide-search" aria-label={t('CALENDARS.SEARCH')} title={t('CALENDARS.SEARCH')} onClick={() => setSearchOpen(true)} />
                        <Button slate ghost icon="i-lucide-calendars" aria-label={t('CALENDARS.MANAGE')} title={t('CALENDARS.MANAGE')} className="lg:hidden" onClick={() => setCalendarListOpen(true)} />
                        <div className="max-md:order-last max-md:w-full">
                            <Segmented options={viewOptions} value={view} onChange={value => setView(value as NotebookView)} ariaLabel={t('NOTEBOOK.VIEW')} />
                        </div>
                    </header>

                    {searchOpen ? (
                        <div className="flex flex-none items-center gap-2 px-4 pb-3 md:px-6">
                            <Input
                                value={searchText}
                                placeholder={t('CALENDARS.SEARCH_PLACEHOLDER')}
                                aria-label={t('CALENDARS.SEARCH')}
                                autoFocus
                                className="flex-1"
                                onChange={event => setSearchText(event.target.value)}
                                onKeyDown={event => event.key === 'Escape' && closeSearch()}
                            />
                            <Button slate ghost icon="i-lucide-x" aria-label={t('CALENDARS.CLOSE_SEARCH')} title={t('CALENDARS.CLOSE_SEARCH')} onClick={closeSearch} />
                        </div>
                    ) : null}

                    {searchOpen && searchText.trim() ? (
                        <CalendarSearchResults accountId={accountId} text={searchText.trim()} calendars={calendarAccounts.calendars} onPick={openSearchResult} />
                    ) : view === 'gantt' ? (
                        <NotebookGantt month={selectedDay} entries={entries.dated} />
                    ) : view === 'week' || view === 'day' ? (
                        <NotebookTimeGrid
                            days={visibleDays(view, selectedDay)}
                            byDay={byDay}
                            onOpenDay={view === 'week' ? openDay : undefined}
                            onCreateAt={createAt}
                        />
                    ) : view === 'month' ? (
                        <NotebookMonth
                            month={selectedDay}
                            byDay={byDay}
                            selectedDay={selectedDay}
                            onSelectDay={setSelectedDay}
                            onCreateOn={createOn}
                            onOpenDay={openDay}
                            agenda={<NotebookAgenda title={selectedDay} entries={byDay.get(dayKey(selectedDay)) ?? []} onOpenNote={openNote} />}
                        />
                    ) : (
                        <NotebookAgenda.List byDay={byDay} undated={entries.undated} onOpenNote={openNote} />
                    )}
                </div>
                </div>

            </NotebookActionsProvider>

            {/* Nút tạo tròn ở góc phải dưới; điện thoại đặt trên thanh tab dưới (cao 60px) cho vừa tầm ngón cái. */}
            <Button
                lg
                icon="i-lucide-plus"
                aria-label={t('NOTEBOOK.CREATE')}
                title={t('NOTEBOOK.CREATE')}
                className="fixed end-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 !rounded-full shadow-overlay md:end-8 md:bottom-8 md:!size-14"
                onClick={() => createOn(selectedDay)}
            />

            <BottomSheet isOpen={calendarListOpen} title={t('CALENDARS.MANAGE')} onClose={() => setCalendarListOpen(false)} contentClassName="px-3 pb-4">
                <CalendarList state={calendarAccounts} showsTitle={false} />
            </BottomSheet>

            {moveDialog}

            {dialog?.type === 'note' ? (
                <NoteDialog
                    key="note"
                    accountId={accountId}
                    target={dialog.target}
                    onOpenSource={openSource}
                    calendars={calendarAccounts.writableCalendars}
                    onSwitchToEvent={draft => setDialog({ type: 'event', target: { kind: 'new', ...draft } })}
                    onClose={() => setDialog(current => (current?.type === 'note' ? null : current))}
                />
            ) : dialog?.type === 'event' ? (
                <EventDialog
                    key="event"
                    accountId={accountId}
                    target={dialog.target}
                    calendars={calendarAccounts.writableCalendars}
                    eventColorsOf={calendarAccounts.eventColorsOf}
                    onSwitchToNote={draft => setDialog({ type: 'note', target: { kind: 'new', content: draft.content, dueAt: draft.dueAt, allDay: draft.allDay } })}
                    onClose={() => setDialog(current => (current?.type === 'event' ? null : current))}
                />
            ) : null}
        </Dashboard>
    );
}
