import { createContext, useContext } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import Button from 'dashboard/components-next/button/Button';
import Checkbox from 'dashboard/components-next/checkbox/Checkbox';
import ChannelIcon from 'dashboard/components-next/icon/ChannelIcon';
import Icon from 'dashboard/components-next/icon/Icon';
import Popover from 'dashboard/components-next/popover/Popover';
import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../i18n';
import { announceNotesChanged, updateNote } from './api';
import type { NotebookNote } from './api';
import { WRAPPING_TEXT } from './NoteChip';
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

// Thẻ xem nhanh: ô tích xong + tiêu đề, ghi chú thêm và nguồn chữ nhạt, viên ngày giờ;
// chân thẻ: Sửa bên trái, kênh nguồn ở giữa, nút tròn màu kênh mở tin gốc (không có tin gốc thì là Sửa).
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
    const primaryAction = note.source
        ? { icon: 'i-lucide-arrow-up-right', label: t('NOTEBOOK.OPEN_SOURCE'), run: () => (hide(), openSource(note)) }
        : { icon: 'i-lucide-pencil', label: t('NOTEBOOK.EDIT'), run: edit };

    return (
        <div className="flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-4 p-4 max-md:w-full">
            <div className="flex items-start gap-3">
                <Checkbox checked={done} title={t(done ? 'NOTEBOOK.UNDO_DONE' : 'NOTEBOOK.MARK_DONE')} className="mt-1 shrink-0" onChange={toggleDone} />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <p className={`m-0 whitespace-pre-wrap break-words text-base font-semibold leading-6 ${done ? 'text-n-slate-10 line-through' : 'text-n-slate-12'}`}>{title}</p>
                    {details ? <p className="m-0 whitespace-pre-wrap break-words text-sm text-n-slate-11">{details}</p> : null}
                    {note.source ? <NoteSourceLine source={note.source} /> : null}
                </div>
            </div>

            {when ? (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-n-surface-field px-3 py-1 text-xs font-medium text-n-slate-12">
                        <Icon icon="i-lucide-calendar" className="size-3.5 shrink-0 text-n-slate-11" />
                        {when}
                    </span>
                    {note.pinned_at ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-n-surface-field px-3 py-1 text-xs font-medium text-n-slate-12">
                            <Icon icon="i-lucide-pin" className="size-3.5 shrink-0 text-n-slate-11" />
                            {t('NOTEBOOK.PINNED')}
                        </span>
                    ) : null}
                </div>
            ) : null}

            <div className="flex items-center gap-2">
                <Button type="button" sm slate ghost icon="i-lucide-pencil" title={t('NOTEBOOK.EDIT')} aria-label={t('NOTEBOOK.EDIT')} onClick={edit} />
                <span className="flex min-w-0 flex-1 items-center justify-center gap-1.5 text-sm font-medium text-n-slate-12">
                    {note.source?.inbox ? (
                        <>
                            <ChannelIcon inbox={note.source.inbox} className="size-4 shrink-0" />
                            <span className={WRAPPING_TEXT}>{note.source.inbox.name}</span>
                        </>
                    ) : (
                        <span className="text-n-slate-11">{t('NOTEBOOK.HANDWRITTEN')}</span>
                    )}
                </span>
                <button
                    type="button"
                    title={primaryAction.label}
                    aria-label={primaryAction.label}
                    className={`grid size-10 shrink-0 place-content-center rounded-full p-0 shadow-sm hover:brightness-110 ${tone.chip}`}
                    onClick={primaryAction.run}
                >
                    <Icon icon={primaryAction.icon} className="size-5" />
                </button>
            </div>
        </div>
    );
}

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
            <Popover align="start" triggerClassName="flex min-w-0 flex-1" trigger={() => children} content={({ hide }) => <PreviewCard note={note} hide={hide} />} />
        </span>
    );
}
