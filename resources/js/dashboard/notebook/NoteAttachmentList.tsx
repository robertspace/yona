import Button from 'dashboard/components-next/button/Button';
import FileIcon, { extensionOf } from 'dashboard/components-next/icon/FileIcon';
import Icon from 'dashboard/components-next/icon/Icon';
import { formatBytes } from 'shared/helpers/FileHelper';
import { t } from '../../i18n';
import type { NoteAttachment } from './api';
import { WRAPPING_TEXT } from './EntryChip';

// Một tệp hiển thị trong ghi chú: đã lưu (có đường dẫn mở) hoặc đang tải lên.
export interface NoteFileItem {
    key: string;
    filename: string;
    fileSize: number | null;
    url: string | null;
    thumbUrl: string | null;
    isImage: boolean;
    isUploading?: boolean;
}

export const fileItemOf = (file: NoteAttachment): NoteFileItem => ({
    key: `saved-${file.id}`,
    filename: file.filename,
    fileSize: file.file_size,
    url: file.file_url,
    thumbUrl: file.thumb_url || file.file_url,
    isImage: file.file_type === 'image',
});

// Danh sách tệp của ghi chú, dùng ở thẻ xem nhanh (chỉ mở) và hộp sửa (có nút bỏ tệp).
// Ảnh hiện ô xem trước nhỏ, tệp khác hiện biểu tượng + tên đầy đủ (xuống dòng, không cắt) + dung lượng.
export default function NoteAttachmentList({ files, onRemove }: { files: NoteFileItem[]; onRemove?: (key: string) => void }) {
    if (files.length === 0) return null;

    return (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {files.map(file => {
                const preview = file.isImage && file.thumbUrl ? (
                    <img src={file.thumbUrl} alt="" className="size-10 shrink-0 rounded-md object-cover" />
                ) : file.isUploading ? (
                    <span className="grid size-10 shrink-0 place-content-center rounded-md bg-n-surface-panel text-n-slate-11">
                        <Icon icon="i-lucide-loader-circle" className="size-4 animate-spin" />
                    </span>
                ) : (
                    <FileIcon fileType={extensionOf(file.filename)} className="size-10" />
                );
                const details = (
                    <span className="flex min-w-0 flex-1 flex-col">
                        <span className={`${WRAPPING_TEXT} text-sm font-medium text-n-slate-12`}>{file.filename}</span>
                        <span className="text-xs text-n-slate-11">{file.isUploading ? t('NOTEBOOK.UPLOADING') : file.fileSize ? formatBytes(file.fileSize) : ''}</span>
                    </span>
                );

                return (
                    <li key={file.key} className="flex items-center gap-2 rounded-lg bg-n-surface-field p-1.5 pe-2">
                        {file.url ? (
                            <a href={file.url} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-center gap-2.5 hover:underline">
                                {preview}
                                {details}
                            </a>
                        ) : (
                            <span className="flex min-w-0 flex-1 items-center gap-2.5">
                                {preview}
                                {details}
                            </span>
                        )}
                        {onRemove ? (
                            <Button type="button" xs slate ghost icon="i-lucide-x" aria-label={t('NOTEBOOK.REMOVE_ATTACHMENT')} title={t('NOTEBOOK.REMOVE_ATTACHMENT')} onClick={() => onRemove(file.key)} />
                        ) : null}
                    </li>
                );
            })}
        </ul>
    );
}
