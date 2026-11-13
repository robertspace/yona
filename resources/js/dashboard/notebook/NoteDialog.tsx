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
import type { NoteColor, NotebookNote, NoteChanges, NoteOrigin } from './api';
import { uploadFile } from 'dashboard/helper/uploadHelper';
import NoteAttachmentList, { fileItemOf } from './NoteAttachmentList';
import type { NoteFileItem } from './NoteAttachmentList';
import NoteColorPicker from './NoteColorPicker';
import NoteDateTimeField from './NoteDateTimeField';
import NoteSourceLine from './NoteSourceLine';
import type { ConnectedCalendar } from './calendarAccountsApi';
import CalendarSelect, { YONA_CALENDAR_VALUE } from './CalendarSelect';

const DATETIME_INPUT_FORMAT = "yyyy-MM-dd'T'HH:mm";
const DATE_INPUT_FORMAT = 'yyyy-MM-dd';
const MAX_CONTENT_LENGTH = 5000;
// Nút cạnh ô ngày: vuông, cao bằng ô (40px, điện thoại 44px) để thẳng hàng với ô.
const FIELD_SIDE_BUTTON = '!size-10 max-md:!size-11 justify-center';
// Khớp Note::MAX_ATTACHMENTS phía máy chủ.
const MAX_ATTACHMENTS = 10;

// Tệp trong hộp: reference là id tệp đã gắn, hoặc blob_id của tệp vừa tải lên; null khi còn đang tải.
interface DraftFile {
    reference: number | string | null;
    item: NoteFileItem;
}

const toInputValue = (at: Date, allDay: boolean) => format(at, allDay ? DATE_INPUT_FORMAT : DATETIME_INPUT_FORMAT);

// Cả ngày lưu mốc đầu ngày theo giờ máy, để lịch đặt đúng ô ngày của người lưu.
function dueAtOf(value: string, allDay: boolean): string | null {
    if (!value) return null;
    const at = allDay ? startOfDay(new Date(`${value}T00:00`)) : new Date(value);

    return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

/** Nội dung đang soạn khi người dùng đổi nơi lưu sang một lịch ngoài: hộp sự kiện mở lại với chừng đó. */
export interface SwitchToEventDraft {
    calendarId: number;
    title: string;
    startsAt: Date;
    allDay: boolean;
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
    calendars = [],
    onSwitchToEvent,
    onClose,
}: {
    accountId: number;
    target: NoteDialogTarget;
    onSaved?: (note: NotebookNote) => void;
    onOpenSource?: (note: NotebookNote) => void;
    // Lịch ngoài có quyền ghi: ghi chú mới (không lưu từ tin) có thể chuyển thành sự kiện ở đó.
    calendars?: ConnectedCalendar[];
    onSwitchToEvent?: (draft: SwitchToEventDraft) => void;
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
    const [color, setColor] = useState<NoteColor | null>(editing?.color ?? null);
    const [files, setFiles] = useState<DraftFile[]>(() => (editing?.attachments ?? []).map(file => ({ reference: file.id, item: fileItemOf(file) })));
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [saving, setSaving] = useState(false);
    const isUploading = files.some(file => file.reference === null);
    const canPin = Boolean(editing?.source ?? (target.kind === 'new' ? target.origin : null));

    useEffect(() => {
        dialogRef.current?.open();
    }, []);

    const canSwitchToEvent = target.kind === 'new' && !target.origin && calendars.length > 0 && Boolean(onSwitchToEvent);
    const switchToEvent = (value: string) => {
        if (value === YONA_CALENDAR_VALUE || !onSwitchToEvent) return;
        const firstLine = content.trim().split('\n')[0] ?? '';
        const due = dueValue ? new Date(allDay ? `${dueValue}T00:00` : dueValue) : new Date();
        dialogRef.current?.close();
        onSwitchToEvent({ calendarId: Number(value), title: firstLine, startsAt: Number.isNaN(due.getTime()) ? new Date() : due, allDay });
    };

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

    // Tệp tải lên ngay khi chọn; lưu ghi chú gửi kèm tham chiếu của tệp đã tải xong.
    const attachFiles = (picked: FileList | null) => {
        const room = MAX_ATTACHMENTS - files.length;
        const chosen = Array.from(picked ?? []);
        if (chosen.length > room) useAlert(t('NOTEBOOK.ATTACHMENT_LIMIT', { count: MAX_ATTACHMENTS }));
        chosen.slice(0, Math.max(0, room)).forEach(file => {
            const key = `new-${crypto.randomUUID()}`;
            const isImage = file.type.startsWith('image/');
            const localUrl = isImage ? URL.createObjectURL(file) : null;
            const item: NoteFileItem = { key, filename: file.name, fileSize: file.size, url: null, thumbUrl: localUrl, isImage, isUploading: true };
            setFiles(current => [...current, { reference: null, item }]);
            uploadFile(file, accountId)
                .then(({ blobId }) =>
                    setFiles(current => current.map(draft => (draft.item.key === key ? { reference: String(blobId), item: { ...item, isUploading: false } } : draft))),
                )
                .catch(() => {
                    useAlert(t('NOTEBOOK.UPLOAD_FAILED', { name: file.name }));
                    setFiles(current => current.filter(draft => draft.item.key !== key));
                });
        });
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const removeFile = (key: string) => setFiles(current => current.filter(draft => draft.item.key !== key));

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
            color,
            attachments: files.flatMap(draft => (draft.reference === null ? [] : [draft.reference])),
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
            showCloseButton
            overflowYAuto
            confirmButtonLabel={t('NOTEBOOK.SAVE')}
            disableConfirmButton={!content.trim() || isRangeReversed || isUploading}
            isLoading={saving}
            onConfirm={() => void save()}
            onClose={onClose}
        >
            <div className="flex flex-col gap-4">
                {canSwitchToEvent ? <CalendarSelect value={YONA_CALENDAR_VALUE} calendars={calendars} includeYona onChange={switchToEvent} /> : null}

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
                                <span aria-hidden className={`${FIELD_SIDE_BUTTON} shrink-0`} />
                            </div>
                        </>
                    ) : null}
                    <span className="text-sm font-medium text-n-slate-12">{hasEnd ? t('NOTEBOOK.ENDS') : t('NOTEBOOK.DUE')}</span>
                    <div className="flex items-start gap-2">
                        <NoteDateTimeField label={hasEnd ? t('NOTEBOOK.ENDS') : t('NOTEBOOK.DUE')} value={dueValue} allDay={allDay} onChange={setDueValue} />
                        {/* Nút × cao bằng ô ngày để nằm giữa ô; lịch nhỏ mở ra bên dưới thì nút vẫn ở hàng đầu. */}
                        {hasEnd ? (
                            <Button type="button" sm slate ghost icon="i-lucide-x" title={t('NOTEBOOK.REMOVE_END')} aria-label={t('NOTEBOOK.REMOVE_END')} className={FIELD_SIDE_BUTTON} onClick={removeEnd} />
                        ) : dueValue ? (
                            <Button type="button" sm slate ghost icon="i-lucide-x" title={t('NOTEBOOK.CLEAR_DUE')} aria-label={t('NOTEBOOK.CLEAR_DUE')} className={FIELD_SIDE_BUTTON} onClick={() => setDueValue('')} />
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

                <NoteColorPicker value={color} onChange={setColor} />

                <div className="flex flex-col gap-2">
                    <NoteAttachmentList files={files.map(draft => draft.item)} onRemove={removeFile} />
                    {files.length < MAX_ATTACHMENTS ? (
                        <Button type="button" sm slate faded icon="i-lucide-paperclip" label={t('NOTEBOOK.ATTACH')} className="self-start" onClick={() => fileInputRef.current?.click()} />
                    ) : null}
                    <input ref={fileInputRef} type="file" multiple hidden onChange={event => attachFiles(event.target.files)} />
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
