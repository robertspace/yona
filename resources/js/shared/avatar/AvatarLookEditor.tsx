import Button from 'dashboard/components-next/button/Button';
import Input from 'dashboard/components-next/input/Input';
import Segmented from 'dashboard/components-next/segmented/Segmented';
import { t } from '../../i18n';
import GeneratedAvatar from './GeneratedAvatar';
import {
    AVATAR_COLOR_COUNT,
    AVATAR_SHAPE_COUNT,
    AVATAR_TEXT_MAX_LENGTH,
    avatarLookColors,
    naturalColorOfShape,
    randomAvatarLook,
} from './avatarLook';
import type { AvatarLook, AvatarLookStyle } from './avatarLook';

const PREVIEW_SIZE_CLASS = 'size-24 rounded-3xl';
const CHOICE_CLASS = 'rounded-lg outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-n-brand';
const CHOICE_SELECTED_CLASS = 'ring-2 ring-n-brand';
const CHOICE_IDLE_CLASS = 'ring-1 ring-n-weak hover:ring-n-strong';

interface AvatarLookEditorProps {
    value: AvatarLook;
    // Tên chủ thể, để gợi ý chữ cái đầu khi bấm "Ngẫu nhiên".
    name: string;
    onChange: (look: AvatarLook) => void;
}

const range = (count: number, from: number) => Array.from({ length: count }, (_, index) => index + from);

// Trình chọn avatar tự tạo: kiểu (hình hoặc chữ), chữ, hình và màu chọn độc lập, xem trước ngay.
// Dùng chung cho avatar cá nhân và avatar nhóm; kết quả lưu như ảnh đại diện.
export default function AvatarLookEditor({ value, name, onChange }: AvatarLookEditorProps) {
    const choice = (selected: boolean) => `${CHOICE_CLASS} ${selected ? CHOICE_SELECTED_CLASS : CHOICE_IDLE_CLASS}`;

    return (
        <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4">
                <div className={`${PREVIEW_SIZE_CLASS} overflow-hidden shrink-0`}>
                    <GeneratedAvatar look={value} />
                </div>
                <div className="flex flex-col gap-2 min-w-0 flex-1">
                    <Segmented
                        size="sm"
                        ariaLabel={t('AVATAR_EDITOR.STYLE')}
                        value={value.style}
                        onChange={style => onChange({ ...value, style: style as AvatarLookStyle })}
                        options={[
                            { value: 'shape', label: t('AVATAR_EDITOR.STYLE_SHAPE') },
                            { value: 'character', label: t('AVATAR_EDITOR.STYLE_CHARACTER') },
                        ]}
                    />
                    <Button
                        type="button"
                        faded
                        slate
                        sm
                        icon="i-lucide-shuffle"
                        label={t('AVATAR_EDITOR.SHUFFLE')}
                        className="self-start"
                        onClick={() => onChange(randomAvatarLook(name, value.style))}
                    />
                </div>
            </div>

            {value.style === 'character' ? (
                <Input
                    label={t('AVATAR_EDITOR.TEXT')}
                    value={value.text}
                    maxLength={AVATAR_TEXT_MAX_LENGTH}
                    onChange={event => onChange({ ...value, text: event.target.value })}
                />
            ) : (
                <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-n-slate-11">{t('AVATAR_EDITOR.SHAPE')}</span>
                    <div className="grid grid-cols-10 gap-1.5 max-h-36 overflow-y-auto p-0.5">
                        {range(AVATAR_SHAPE_COUNT, 1).map(shape => (
                            <button
                                key={shape}
                                type="button"
                                aria-pressed={value.shape === shape}
                                className={`${choice(value.shape === shape)} aspect-square overflow-hidden`}
                                onClick={() => onChange({ ...value, shape, color: naturalColorOfShape(shape) })}
                            >
                                <GeneratedAvatar look={{ ...value, shape }} />
                            </button>
                        ))}
                    </div>
                </div>
            )}

            <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-n-slate-11">{t('AVATAR_EDITOR.COLOR')}</span>
                <div className="grid grid-cols-10 gap-1.5 p-0.5">
                    {range(AVATAR_COLOR_COUNT, 0).map(color => (
                        <button
                            key={color}
                            type="button"
                            aria-pressed={value.color === color}
                            aria-label={`${t('AVATAR_EDITOR.COLOR')} ${color + 1}`}
                            className={`${choice(value.color === color)} aspect-square`}
                            style={{ backgroundColor: avatarLookColors({ ...value, color }).foreground }}
                            onClick={() => onChange({ ...value, color })}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}
