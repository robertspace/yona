import { forwardRef, useImperativeHandle, useRef, useState } from 'react';

import Dialog from 'dashboard/components-next/dialog/Dialog';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import { useAlert } from 'dashboard/composables/useAlert';
import { t } from '../../i18n';
import AvatarLookEditor from './AvatarLookEditor';
import { randomAvatarLook } from './avatarLook';
import type { AvatarLook } from './avatarLook';
import { avatarLookBlob } from './generatedAvatarUri';

interface AvatarLookDialogProps {
    // Tên chủ thể, để gợi ý chữ cái đầu.
    name: string;
    onConfirm: (image: File) => void | Promise<unknown>;
}

// Hộp tự tạo avatar cá nhân: chọn kiểu, chữ, hình, màu rồi lưu thành ảnh đại diện.
const AvatarLookDialog = forwardRef<DialogHandle, AvatarLookDialogProps>(function AvatarLookDialog({ name, onConfirm }, ref) {
    const dialogRef = useRef<DialogHandle>(null);
    const [look, setLook] = useState<AvatarLook>(() => randomAvatarLook(name));
    const [isSubmitting, setSubmitting] = useState(false);

    useImperativeHandle(ref, () => ({
        open: () => {
            setLook(randomAvatarLook(name));
            dialogRef.current?.open();
        },
        close: () => dialogRef.current?.close(),
    }));

    const confirm = async () => {
        setSubmitting(true);
        try {
            const blob = await avatarLookBlob(look);
            await onConfirm(new File([blob], 'avatar.png', { type: blob.type }));
            dialogRef.current?.close();
        } catch {
            useAlert(t('AVATAR_EDITOR.RENDER_FAILED'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog
            ref={dialogRef}
            type="edit"
            title={t('AVATAR_EDITOR.TITLE')}
            confirmButtonLabel={t('CHAT.GROUP.SAVE')}
            isLoading={isSubmitting}
            overflowYAuto
            onConfirm={() => void confirm()}
        >
            <AvatarLookEditor value={look} name={name} onChange={setLook} />
        </Dialog>
    );
});

export default AvatarLookDialog;
