import { useRef } from 'react';

import Avatar from 'dashboard/components-next/avatar/Avatar';
import Button from 'dashboard/components-next/button/Button';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import AvatarLookDialog from 'shared/avatar/AvatarLookDialog';
import { t } from '../../../i18n';

// Port từ dashboard/routes/dashboard/settings/profile/UserProfilePicture.vue
interface UserProfilePictureProps {
    src?: string;
    name?: string;
    // Định danh bền (avatarSeed) cho avatar hình khối khi chưa có ảnh.
    seed?: string;
    onChange: (payload: { file: File; url: string | null }) => void;
    onDelete: () => void;
}

export default function UserProfilePicture({ src = '', name = '', seed, onChange, onDelete }: UserProfilePictureProps) {
    const lookDialogRef = useRef<DialogHandle>(null);

    return (
        <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-n-slate-12">{t('PROFILE_SETTINGS.FORM.PICTURE')}</span>
            <div className="flex items-center gap-4">
                <Avatar src={src} name={name} seed={seed} size={72} allowUpload onUpload={onChange} onDelete={onDelete} />
                <Button
                    type="button"
                    faded
                    slate
                    sm
                    icon="i-lucide-palette"
                    label={t('AVATAR_EDITOR.OPEN')}
                    onClick={() => lookDialogRef.current?.open()}
                />
            </div>
            <AvatarLookDialog ref={lookDialogRef} name={name} onConfirm={file => onChange({ file, url: URL.createObjectURL(file) })} />
        </div>
    );
}
