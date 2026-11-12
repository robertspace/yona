import { useEffect, useRef, useState } from 'react';
import { addDays, addHours, format, startOfDay } from 'date-fns';

import Button from 'dashboard/components-next/button/Button';
import Checkbox from 'dashboard/components-next/checkbox/Checkbox';
import Dialog from 'dashboard/components-next/dialog/Dialog';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import Switch from 'dashboard/components-next/switch/Switch';
import TextArea from 'dashboard/components-next/textarea/TextArea';
import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../i18n';
import { announceNotesChanged, createNote, deleteNote, updateNote } from './api';
import type { NotebookNote, NoteChanges, NoteOrigin } from './api';
import NoteDateTimeField from './NoteDateTimeField';
import NoteSourceLine from './NoteSourceLine';

const DATETIME_INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm";
const DATE_INPUT_FORMAT = 'yyyy-MM-dd';
const MAX_CONTENT_LENGTH = 5000;

const toInputValue = (at: Date, allDay: boolean) => format(at, allDay ? DATE_INPUT_FORMAT : DATETIME_INPUT_FORMAT);

// Cả ngày lưu mốc đầu ngày theo giờ máy, để lịch đặt đúng ô ngày của người lưu.
function dueAtOf(value: string, allDay: boolean): string | null {
    if (!value) return null;
    const at = allDay ? startOfDay(new Date(`${value}T00:00`)) : new Date(value);

    return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

export type NoteDialogTarget =
    | { kind: 'new'; origin?: NoteOrigin; content?: string; dueAt?: Date; allDay?: boolean }
    | { kind: 'edit'; note: NotebookNote };

// Viết, sửa hoặc lưu một tin thành ghi chú: nội dung, hẹn (giờ hoặc cả ngày), ghim trong hội thoại.
export default function NoteDialog({
    accountId,
    target,
    onSaved,
    onOpenSource,
    onClose,
}: {
    accountId: number;
    target: NoteDialogTarget;
    onSaved?: (note: NotebookNote) => void;
    onOpenSource?: (note: NotebookNote) => void;
    onClose: () => void;
}) {
    const dialogRef = useRef<DialogHandle>(null);
    const editing = target.kind === 'edit' ? target.note : null;
    const initialDue = editing?.due_at ? new Date(editing.due_at) : target.kind === 'new' ? target.dueAt : undefined;
    const initialAllDay = editing?.all_day ?? (target.kind === 'new' ? Boolean(target.allDay) : false);

    const [content, setContent] = useState(editing?.content ?? (target.kind === 'new' ? target.content ?? '' : ''));
    const [allDay, setAllDay] = useState(initialAllDay);
    const [dueValue, setDueValue] = useState(initialDue ? toInputValue(initialDue, initialAllDay) : '');
    // Ô "Bắt đầu" chỉ hiện khi ghi chú đã có khoảng thời gian hoặc người dùng mở nó ra.
    const [startValue, setStartValue] = useState(editing?.starts_at ? toInputValue(new Date(editing.starts_at), initialAllDay) : '');
    const [hasEnd, setHasEnd] = useState(Boolean(editing?.starts_at));
    const [pinned, setPinned] = useState(Boolean(editing?.pinned_at));
    const [completed, setCompleted] = useState(Boolean(editing?.completed_at));
    const [saving, setSaving] = useState(false);
    const canPin = Boolean(editing?.source ?? (target.kind === 'new' ? target.origin : null));

    useEffect(() => {
        dialogRef.current?.open();
    }, []);

    const startAt = hasEnd ? dueAtOf(startValue, allDay) : null;
    const dueAt = dueAtOf(dueValue, allDay);
    const isRangeReversed = Boolean(startAt && dueAt && startAt >= dueAt);

    const toggleAllDay = () => {
        const next = !allDay;
        const convert = (value: string) => {
            const current = value ? new Date(allDay ? `${value}T09:00` : value) : null;

            return current && !Number.isNaN(current.getTime()) ? toInputValue(current, next) : value;
        };
        setAllDay(next);
        setDueValue(convert);
        setStartValue(convert);
    };

    // Ghi chú một mốc thêm giờ kết thúc: mốc đang có thành giờ bắt đầu, kết thúc mặc định sau đó một tiếng
    // (cả ngày thì hôm sau). Bỏ giờ kết thúc thì ghi chú quay về một mốc là giờ bắt đầu.
    const addEnd = () => {
        const start = new Date(allDay ? `${dueValue}T00:00` : dueValue);
        if (Number.isNaN(start.getTime())) return;
        setStartValue(dueValue);
        setDueValue(toInputValue(allDay ? addDays(start, 1) : addHours(start, 1), allDay));
        setHasEnd(true);
    };

    const removeEnd = () => {
        setDueValue(startValue);
        setStartValue('');
        setHasEnd(false);
    };

    const save = async () => {
        const trimmed = content.trim();
        if (!trimmed) return;
        const changes: NoteChanges & { content: string } = {
            content: trimmed,
            starts_at: dueAt ? startAt : null,
            due_at: dueAt,
            all_day: allDay && Boolean(dueValue),
            ...(canPin ? { pinned } : {}),
            ...(editing ? { completed } : {}),
        };

        setSaving(true);
        try {
            const note = editing
                ? await updateNote(accountId, editing.id, changes)
                : await createNote(accountId, changes, target.kind === 'new' ? target.origin : undefined);
            announceNotesChanged();
            useAlert(t('NOTEBOOK.SAVED'));
            onSaved?.(note);
            dialogRef.current?.close();
        } catch {
            useAlert(t('NOTEBOOK.SAVE_FAILED'));
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        if (!editing) return;
        try {
            await deleteNote(accountId, editing.id);
            announceNotesChanged();
            useAlert(t('NOTEBOOK.DELETED'));
            dialogRef.current?.close();
        } catch {
            useAlert(t('NOTEBOOK.SAVE_FAILED'));
        }
    };

    return (
        <Dialog
            ref={dialogRef}
            title={editing ? t('NOTEBOOK.EDIT_TITLE') : t('NOTEBOOK.NEW_TITLE')}
            width="md"
            confirmButtonLabel={t('NOTEBOOK.SAVE')}
            disableConfirmButton={!content.trim() || isRangeReversed}
            isLoading={saving}
            onConfirm={() => void save()}
            onClose={onClose}
        >
            <div className="flex flex-col gap-4">
                {editing?.source ? (
                    <div className="flex items-center gap-2 rounded-lg bg-n-surface-field px-3 py-2">
                        <NoteSourceLine source={editing.source} className="flex-1" />
                        {onOpenSource ? (
                            <Button
                                type="button"
                                xs
                                slate
                                faded
                                icon="i-lucide-external-link"
                                label={t('NOTEBOOK.OPEN_SOURCE')}
                                onClick={() => {
                                    dialogRef.current?.close();
                                    onOpenSource(editing);
                                }}
                            />
                        ) : null}
                    </div>
                ) : null}

                <TextArea
                    value={content}
                    onChange={setContent}
                    placeholder={t('NOTEBOOK.CONTENT_PLACEHOLDER')}
                    maxLength={MAX_CONTENT_LENGTH}
                    autoHeight
                    minHeight="5rem"
                    maxHeight="12rem"
                    autofocus
                />

                <div className="flex flex-col gap-2">
                    {hasEnd ? (
                        <>
                            <span className="text-sm font-medium text-n-slate-12">{t('NOTEBOOK.STARTS')}</span>
                            {/* Chừa chỗ bằng nút bỏ giờ kết thúc để hai hàng ngày giờ thẳng cột. */}
                            <div className="flex items-start gap-2">
                                <NoteDateTimeField label={t('NOTEBOOK.STARTS')} value={startValue} allDay={allDay} onChange={setStartValue} />
                                <span aria-hidden className="w-8 shrink-0" />
                            </div>
                        </>
                    ) : null}
                    <span className="text-sm font-medium text-n-slate-12">{hasEnd ? t('NOTEBOOK.ENDS') : t('NOTEBOOK.DUE')}</span>
                    <div className="flex items-start gap-2">
                        <NoteDateTimeField label={hasEnd ? t('NOTEBOOK.ENDS') : t('NOTEBOOK.DUE')} value={dueValue} allDay={allDay} onChange={setDueValue} />
                        {hasEnd ? (
                            <Button type="button" sm slate ghost icon="i-lucide-x" title={t('NOTEBOOK.REMOVE_END')} aria-label={t('NOTEBOOK.REMOVE_END')} onClick={removeEnd} />
                        ) : dueValue ? (
                            <Button type="button" sm slate ghost icon="i-lucide-x" title={t('NOTEBOOK.CLEAR_DUE')} aria-label={t('NOTEBOOK.CLEAR_DUE')} onClick={() => setDueValue('')} />
                        ) : null}
                    </div>
                    {isRangeReversed ? <p className="mb-0 text-xs text-n-ruby-11">{t('NOTEBOOK.RANGE_REVERSED')}</p> : null}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex min-h-11 items-center gap-2 text-sm text-n-slate-12">
                            <Checkbox checked={allDay} onChange={toggleAllDay} />
                            {t('NOTEBOOK.ALL_DAY')}
                        </label>
                        {!hasEnd && dueValue ? (
                            <Button type="button" sm link icon="i-lucide-plus" label={t('NOTEBOOK.ADD_END')} onClick={addEnd} />
                        ) : null}
                    </div>
                </div>

                {canPin || editing ? (
                    <div className="flex flex-col">
                        {canPin ? <Switch value={pinned} label={t('NOTEBOOK.PIN_IN_CONVERSATION')} onChange={setPinned} /> : null}
                        {editing ? <Switch value={completed} label={t('NOTEBOOK.DONE')} onChange={setCompleted} /> : null}
                    </div>
                ) : null}

                {editing ? (
                    <Button type="button" sm ruby link icon="i-lucide-trash-2" label={t('NOTEBOOK.DELETE')} className="self-start" onClick={() => void remove()} />
                ) : null}
            </div>
        </Dialog>
    );
}
