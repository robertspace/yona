import { createContext, useContext } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import Button from 'dashboard/components-next/button/Button';
import ConfirmButton from 'dashboard/components-next/button/ConfirmButton';
import ChannelIcon from 'dashboard/components-next/icon/ChannelIcon';
import Icon from 'dashboard/components-next/icon/Icon';
import Popover from 'dashboard/components-next/popover/Popover';
import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../i18n';
import { announceNotesChanged, deleteNote, updateNote } from './api';
import type { NotebookNote } from './api';
import { WRAPPING_TEXT } from './NoteChip';
import { DoneMark } from './DoneMark';
import NoteAttachmentList, { fileItemOf } from './NoteAttachmentList';
import NoteSourceLine from './NoteSourceLine';
import { dayTitle, noteStart, noteTime, spansDays } from './notebookCalendar';
import { noteTone } from './noteTone';

// Việc làm được với một ghi chú từ bất kỳ đâu trên lịch: trang Sổ tay cấp một lần cho mọi thẻ.
export interface NotebookActions {
    accountId: number;
    editNote: (note: NotebookNote) => void;
    openSource: (note: NotebookNote) => void;
}

const NotebookActionsContext = createContext<NotebookActions | null>(null);

export const NotebookActionsProvider = NotebookActionsContext.Provider;

function useNotebookActions(): NotebookActions {
    const actions = useContext(NotebookActionsContext);
    if (!actions) throw new Error('NotePreview cần nằm trong NotebookActionsProvider');

    return actions;
}

// Ngày giờ đầy đủ của ghi chú cho thẻ xem nhanh: "Thứ Năm, 12/11 · 14:00–15:00", hoặc từ ngày tới ngày.
function whenOf(note: NotebookNote): string {
    if (!note.due_at) return '';
    const due = new Date(note.due_at);
    if (spansDays(note)) return `${dayTitle(noteStart(note))} – ${dayTitle(due)}`;
    const time = noteTime(note);

    return time ? `${dayTitle(due)} · ${time}` : `${dayTitle(due)} · ${t('NOTEBOOK.ALL_DAY')}`;
}

// Dòng đầu là tiêu đề, phần còn lại (nếu có) là ghi chú thêm, như thẻ việc quen dùng.
function splitContent(content: string): { title: string; details: string } {
    const [title, ...rest] = content.trim().split('\n');

    return { title, details: rest.join('\n').trim() };
}

// Thẻ xem nhanh: chấm màu kênh (đã xong thì dấu tích) + tiêu đề, ghi chú thêm và nguồn chữ nhạt, viên ngày giờ và kênh;
// chân thẻ là các thao tác hay dùng, có chữ và màu riêng: Xong (xanh ngọc), Sửa (xanh dương),
// Xoá (đỏ, bấm hai lần để chắc), Mở tin gốc (màu kênh).
// Chân thẻ: Xong, Sửa, Xoá rộng bằng nhau trên một hàng, Mở tin gốc trải hết hàng dưới; điện thoại cao 44px.
const TOUCH_BUTTON = 'w-full max-md:!h-11';

function PreviewCard({ note, hide }: { note: NotebookNote; hide: () => void }) {
    const { accountId, editNote, openSource } = useNotebookActions();
    const done = Boolean(note.completed_at);
    const tone = noteTone(note);
    const { title, details } = splitContent(note.content);
    const when = whenOf(note);

    const toggleDone = () => {
        updateNote(accountId, note.id, { completed: !done })
            .then(() => {
                announceNotesChanged();
                hide();
            })
            .catch(() => useAlert(t('NOTEBOOK.SAVE_FAILED')));
    };
    const edit = () => {
        hide();
        editNote(note);
    };
    const remove = () => {
        deleteNote(accountId, note.id)
            .then(() => {
                announceNotesChanged();
                useAlert(t('NOTEBOOK.DELETED'));
                hide();
            })
            .catch(() => useAlert(t('NOTEBOOK.SAVE_FAILED')));
    };

    return (
        <div className="flex w-[min(25rem,calc(100vw-2rem))] flex-col gap-4 p-4 max-md:w-full">
            <div className="flex items-start gap-3">
                {done ? <DoneMark className="mt-1" /> : <span aria-hidden className={`mt-2 size-2.5 shrink-0 rounded-full ${tone.dot}`} />}
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <p className="m-0 whitespace-pre-wrap break-words text-base font-semibold leading-6 text-n-slate-12">{title}</p>
                    {details ? <p className="m-0 whitespace-pre-wrap break-words text-sm text-n-slate-11">{details}</p> : null}
                    {note.source ? <NoteSourceLine source={note.source} /> : null}
                </div>
            </div>

            <NoteAttachmentList files={note.attachments.map(fileItemOf)} />

            {when ? (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-n-surface-field px-3 py-1 text-xs font-medium text-n-slate-12">
                        <Icon icon="i-lucide-calendar" className="size-3.5 shrink-0 text-n-slate-11" />
                        {when}
                    </span>
                    {note.source?.inbox ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-n-surface-field px-3 py-1 text-xs font-medium text-n-slate-12">
                            <ChannelIcon inbox={note.source.inbox} className="size-3.5 shrink-0" />
                            <span className={WRAPPING_TEXT}>{note.source.inbox.name}</span>
                        </span>
                    ) : null}
                    {note.pinned_at ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-n-surface-field px-3 py-1 text-xs font-medium text-n-slate-12">
                            <Icon icon="i-lucide-pin" className="size-3.5 shrink-0 text-n-slate-11" />
                            {t('NOTEBOOK.PINNED')}
                        </span>
                    ) : null}
                </div>
            ) : null}

            <div className="grid grid-cols-3 gap-2 border-t border-n-weak pt-3">
                <Button type="button" sm teal faded icon={done ? 'i-lucide-rotate-ccw' : 'i-lucide-check'} label={t(done ? 'NOTEBOOK.UNDO_DONE' : 'NOTEBOOK.DONE_SHORT')} className={TOUCH_BUTTON} onClick={toggleDone} />
                <Button type="button" sm blue faded icon="i-lucide-pencil" label={t('NOTEBOOK.EDIT')} className={TOUCH_BUTTON} onClick={edit} />
                <ConfirmButton variant="faded" color="ruby" confirmColor="ruby" icon="i-lucide-trash-2" label={t('NOTEBOOK.DELETE_SHORT')} confirmLabel={t('NOTEBOOK.CONFIRM_DELETE')} className={`md:!h-8 ${TOUCH_BUTTON}`} onClick={remove} />
                {note.source ? (
                    <button
                        type="button"
                        className={`col-span-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold hover:brightness-110 ${TOUCH_BUTTON} ${tone.chip}`}
                        onClick={() => {
                            hide();
                            openSource(note);
                        }}
                    >
                        <Icon icon="i-lucide-arrow-up-right" className="size-4" />
                        {t('NOTEBOOK.OPEN_SOURCE')}
                    </button>
                ) : null}
            </div>
        </div>
    );
}

// Thẻ xem nhanh đóng ngay khi nhấn chuột ra ngoài, nhưng cú bấm đó vẫn đi xuống ô lịch bên dưới. Lịch hỏi
// hàm này để cú bấm vừa dùng để đóng thẻ không tạo thêm ghi chú mới.
const DISMISS_CLICK_WINDOW_MS = 500;
let previewDismissedAt = 0;

export const isClosingPreviewClick = () => performance.now() - previewDismissedAt < DISMISS_CLICK_WINDOW_MS;

// Bọc một thẻ/thanh trên lịch: bấm vào là hiện thẻ xem nhanh với đủ nội dung và việc làm được.
// Máy tính nổi cạnh thẻ, điện thoại thành hộp giữa màn (theo Popover dùng chung). Click dừng ở đây,
// không xuống ô ngày bên dưới (ô ngày bấm vào là tạo ghi chú mới).
export default function NotePreview({
    note,
    className,
    style,
    children,
}: {
    note: NotebookNote;
    className: string;
    style?: CSSProperties;
    children: ReactNode;
}) {
    return (
        <span className={className} style={style} onClick={event => event.stopPropagation()}>
            <Popover
                align="start"
                triggerClassName="flex min-w-0 flex-1"
                onHide={() => {
                    previewDismissedAt = performance.now();
                }}
                trigger={() => children}
                content={({ hide }) => <PreviewCard note={note} hide={hide} />}
            />
        </span>
    );
}
