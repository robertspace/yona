import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';

import Avatar from 'dashboard/components-next/avatar/Avatar';
import Button from 'dashboard/components-next/button/Button';
import Dialog from 'dashboard/components-next/dialog/Dialog';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../i18n';
import AvatarLookEditor from './AvatarLookEditor';
import { randomAvatarLook } from './avatarLook';
import type { AvatarLook } from './avatarLook';
import { avatarLookBlob } from './generatedAvatarUri';
import GeneratedAvatar from './GeneratedAvatar';
import { AVATAR_IMAGE_TYPES, squareAvatarImage } from './squareAvatarImage';

export const CHOICE_SIZE_PX = 48;

type AvatarSource = 'default' | 'photo' | 'generated';
type PendingPhoto = { blob: Blob; url: string };

const SOURCE_CLASS = 'flex flex-col items-center gap-1.5 p-2 rounded-xl text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-n-brand';
const SOURCE_SELECTED_CLASS = 'bg-n-alpha-2 text-n-slate-12 ring-1 ring-n-brand';
const SOURCE_IDLE_CLASS = 'text-n-slate-11 hover:bg-n-alpha-1';

interface AvatarPickerDialogProps {
    title: string;
    description: string;
    // Tên chủ thể, để gợi ý chữ cái đầu khi tự tạo avatar.
    name: string;
    // Lựa chọn mặc định của nơi gọi (vd ghép ảnh thành viên); chọn nó là bỏ ảnh đã tải lên.
    defaultOption: { label: string; preview: ReactNode };
    // `url` là ảnh đang dùng (null = chưa có); ảnh thắng lựa chọn mặc định.
    photo: { url: string | null; onConfirm: (photo: Blob) => Promise<boolean> };
    onConfirm: () => Promise<boolean>;
}

// Hộp đổi avatar dùng chung: chọn nguồn (mặc định, ảnh tải lên hoặc tự tạo hình/chữ) rồi lưu một lần.
const AvatarPickerDialog = forwardRef<DialogHandle, AvatarPickerDialogProps>(function AvatarPickerDialog(
    { title, description, name, defaultOption, photo, onConfirm },
    ref,
) {
    const dialogRef = useRef<DialogHandle>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const currentSource: AvatarSource = photo.url ? 'photo' : 'default';
    const [source, setSource] = useState<AvatarSource>(currentSource);
    const [look, setLook] = useState<AvatarLook>(() => randomAvatarLook(name));
    const [pendingPhoto, setPendingPhoto] = useState<PendingPhoto | null>(null);
    const [isSubmitting, setSubmitting] = useState(false);
    const photoUrl = pendingPhoto?.url ?? photo.url;

    useEffect(() => () => {
        if (pendingPhoto) URL.revokeObjectURL(pendingPhoto.url);
    }, [pendingPhoto]);

    useImperativeHandle(ref, () => ({
        open: () => {
            setSource(currentSource);
            setPendingPhoto(null);
            setLook(randomAvatarLook(name));
            dialogRef.current?.open();
        },
        close: () => dialogRef.current?.close(),
    }));

    const pickPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;

        try {
            const blob = await squareAvatarImage(file);
            setPendingPhoto({ blob, url: URL.createObjectURL(blob) });
            setSource('photo');
        } catch {
            useAlert(t('CHAT.GROUP.PHOTO_UNREADABLE'));
        }
    };

    const canConfirm = (source === 'default' && currentSource !== 'default') || (source === 'photo' && pendingPhoto !== null) || (source === 'generated' && (look.style === 'shape' || look.text.trim() !== ''));

    const confirm = async () => {
        if (!canConfirm || isSubmitting) return;
        setSubmitting(true);
        try {
            const done =
                source === 'photo' && pendingPhoto
                    ? await photo.onConfirm(pendingPhoto.blob)
                    : source === 'generated'
                      ? await photo.onConfirm(await avatarLookBlob(look))
                      : await onConfirm();
            if (done) dialogRef.current?.close();
        } catch {
            useAlert(t('AVATAR_EDITOR.RENDER_FAILED'));
        } finally {
            setSubmitting(false);
        }
    };

    const sourceButton = (value: AvatarSource, label: string, preview: ReactNode, onClick: () => void) => (
        <button
            type="button"
            aria-pressed={source === value}
            className={`${SOURCE_CLASS} ${source === value ? SOURCE_SELECTED_CLASS : SOURCE_IDLE_CLASS}`}
            onClick={onClick}
        >
            {preview}
            <span className="text-center">{label}</span>
        </button>
    );

    return (
        <Dialog
            ref={dialogRef}
            type="edit"
            title={title}
            description={description}
            confirmButtonLabel={t('CHAT.GROUP.SAVE')}
            disableConfirmButton={!canConfirm}
            isLoading={isSubmitting}
            overflowYAuto
            onConfirm={() => void confirm()}
        >
            <div className="flex flex-col gap-5">
                <div className="grid grid-cols-3 gap-2">
                    {sourceButton('default', defaultOption.label, defaultOption.preview, () => setSource('default'))}
                    {sourceButton(
                        'photo',
                        t(photoUrl ? 'CHAT.GROUP.UPLOADED_PHOTO' : 'CHAT.GROUP.UPLOAD_PHOTO'),
                        photoUrl ? (
                            <Avatar src={photoUrl} name="" size={CHOICE_SIZE_PX} roundedFull />
                        ) : (
                            <span className="flex items-center justify-center size-12 rounded-full bg-n-alpha-2 text-n-slate-11">
                                <span className="i-lucide-image-up size-5" aria-hidden="true" />
                            </span>
                        ),
                        () => (photoUrl ? setSource('photo') : fileInputRef.current?.click()),
                    )}
                    {sourceButton(
                        'generated',
                        t('AVATAR_EDITOR.GENERATED'),
                        <span className="block size-12 overflow-hidden rounded-full">
                            <GeneratedAvatar look={look} />
                        </span>,
                        () => setSource('generated'),
                    )}
                </div>

                <input
                    ref={fileInputRef}
                    type="file"
                    accept={AVATAR_IMAGE_TYPES.join(',')}
                    className="hidden"
                    onChange={event => void pickPhoto(event)}
                />
                {source === 'generated' ? <AvatarLookEditor value={look} name={name} onChange={setLook} /> : null}
                {source === 'photo' ? (
                    <Button
                        type="button"
                        faded
                        slate
                        sm
                        icon="i-lucide-image-up"
                        label={t('CHAT.GROUP.UPLOAD_PHOTO')}
                        className="self-center"
                        onClick={() => fileInputRef.current?.click()}
                    />
                ) : null}

            </div>
        </Dialog>
    );
});

export default AvatarPickerDialog;
