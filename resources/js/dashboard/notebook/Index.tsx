import { useCallback, useEffect, useMemo, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { addMonths, setHours, startOfDay, startOfMonth } from 'date-fns';

import Dashboard from 'dashboard/Dashboard';
import Button from 'dashboard/components-next/button/Button';
import Segmented from 'dashboard/components-next/segmented/Segmented';
import type { DashboardPageProps } from 'dashboard/types';
import { t } from '../../i18n';
import { fetchNotesBetween, fetchUndatedNotes, onNotesChanged } from './api';
import type { NotebookNote } from './api';
import NoteDialog from './NoteDialog';
import type { NoteDialogTarget } from './NoteDialog';
import NotebookAgenda from './NotebookAgenda';
import NotebookMonth from './NotebookMonth';
import { dayKey, gridRange, monthTitle, noteSourceUrl, notesByDay } from './notebookCalendar';

type NotebookView = 'month' | 'list';

const NEW_NOTE_HOUR = 9;

export default function NotebookIndex() {
    const { currentAccount } = usePage<DashboardPageProps>().props;
    const accountId = currentAccount.id;
    const [view, setView] = useState<NotebookView>('month');
    const [month, setMonth] = useState(() => startOfMonth(new Date()));
    const [selectedDay, setSelectedDay] = useState(() => startOfDay(new Date()));
    const [datedNotes, setDatedNotes] = useState<NotebookNote[]>([]);
    const [undatedNotes, setUndatedNotes] = useState<NotebookNote[]>([]);
    const [dialogTarget, setDialogTarget] = useState<NoteDialogTarget | null>(null);

    const reload = useCallback(() => {
        const { from, to } = gridRange(month);
        fetchNotesBetween(accountId, from, to).then(setDatedNotes).catch(() => setDatedNotes([]));
        fetchUndatedNotes(accountId).then(setUndatedNotes).catch(() => setUndatedNotes([]));
    }, [accountId, month]);

    useEffect(() => {
        reload();

        return onNotesChanged(reload);
    }, [reload]);

    const byDay = useMemo(() => notesByDay(datedNotes), [datedNotes]);

    const goToMonth = (next: Date) => {
        setMonth(startOfMonth(next));
        setSelectedDay(startOfDay(next));
    };

    const createOn = (day: Date) => setDialogTarget({ kind: 'new', dueAt: setHours(startOfDay(day), NEW_NOTE_HOUR), allDay: true });
    const openNote = (note: NotebookNote) => setDialogTarget({ kind: 'edit', note });
    const openSource = (note: NotebookNote) => {
        const url = noteSourceUrl(accountId, note);
        if (url) router.visit(url);
    };

    const viewOptions = [
        { value: 'month', label: t('NOTEBOOK.VIEW_MONTH') },
        { value: 'list', label: t('NOTEBOOK.VIEW_LIST') },
    ];

    return (
        <Dashboard>
            <div className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col bg-n-surface-app">
                <header className="flex flex-none flex-wrap items-center gap-2 px-4 py-3 md:px-6">
                    <Button slate faded label={t('NOTEBOOK.TODAY')} className="max-md:hidden" onClick={() => goToMonth(new Date())} />
                    <Button slate ghost icon="i-lucide-chevron-left" aria-label={t('NOTEBOOK.PREVIOUS_MONTH')} title={t('NOTEBOOK.PREVIOUS_MONTH')} onClick={() => goToMonth(addMonths(month, -1))} />
                    <Button slate ghost icon="i-lucide-chevron-right" aria-label={t('NOTEBOOK.NEXT_MONTH')} title={t('NOTEBOOK.NEXT_MONTH')} onClick={() => goToMonth(addMonths(month, 1))} />
                    <h1 className="m-0 min-w-0 flex-1 truncate text-xl font-medium text-n-slate-12">{monthTitle(month)}</h1>
                    <div className="max-md:order-last max-md:w-full">
                        <Segmented options={viewOptions} value={view} onChange={value => setView(value as NotebookView)} ariaLabel={t('NOTEBOOK.VIEW')} />
                    </div>
                    <Button icon="i-lucide-plus" label={t('NOTEBOOK.CREATE')} className="max-md:hidden" onClick={() => createOn(selectedDay)} />
                </header>

                {view === 'month' ? (
                    <NotebookMonth
                        month={month}
                        byDay={byDay}
                        selectedDay={selectedDay}
                        onSelectDay={setSelectedDay}
                        onCreateOn={createOn}
                        onOpenNote={openNote}
                        agenda={<NotebookAgenda title={selectedDay} notes={byDay.get(dayKey(selectedDay)) ?? []} onOpenNote={openNote} />}
                    />
                ) : (
                    <NotebookAgenda.List byDay={byDay} undated={undatedNotes} onOpenNote={openNote} />
                )}
            </div>

            {/* Điện thoại: nút tạo nằm trong tầm ngón cái, trên thanh tab dưới (cao 60px). */}
            <Button
                lg
                icon="i-lucide-plus"
                aria-label={t('NOTEBOOK.CREATE')}
                title={t('NOTEBOOK.CREATE')}
                className="md:hidden fixed end-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 !rounded-full shadow-overlay"
                onClick={() => createOn(selectedDay)}
            />

            {dialogTarget ? (
                <NoteDialog accountId={accountId} target={dialogTarget} onOpenSource={openSource} onClose={() => setDialogTarget(null)} />
            ) : null}
        </Dashboard>
    );
}
