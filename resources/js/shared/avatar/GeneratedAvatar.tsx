import Avvvatars from 'avvvatars-react';
import type { CSSProperties } from 'react';

import { avatarLookColors, avatarLookValue } from './avatarLook';
import type { AvatarLook } from './avatarLook';
import { resolveAvatarIdentity } from './avatarSeed';

// Avvvatars dựng hình theo kích thước cố định; dựng ở cỡ này rồi để CSS kéo cho đầy nơi chứa.
export const AVATAR_BASE_SIZE = 100;

// Thân và hình của thư viện đều theo px: ép đầy khung, hình chiếm nửa thân, chữ theo bề rộng khung (cqw). Khung bo góc
// của nơi chứa cắt ra đúng dáng.
const FILL_FRAME_CLASS =
    'block size-full [container-type:inline-size] [&>div]:!size-full [&>div]:!rounded-none [&_span]:!size-1/2 [&_svg]:!size-full [&_p]:!text-[37cqw]';

// Màu tự chọn đè màu thư viện qua biến CSS; chỉ gắn khi có `look`.
const LOOK_COLOR_CLASS =
    '[&>div]:!bg-[var(--avatar-background)] [&_span]:!text-[var(--avatar-foreground)] [&_p]:!text-[var(--avatar-foreground)]';

interface GeneratedAvatarProps {
    // Định danh bền dựng bằng avatarSeed(); thiếu thì dựng theo tên.
    seed?: string;
    name?: string | null;
    // Kiểu người dùng tự chọn; có thì thắng định danh.
    look?: AvatarLook | null;
    alt?: string;
    className?: string;
}

/**
 * Avatar tất định cho chủ thể chưa có ảnh (thư viện avvvatars): cùng định danh luôn ra cùng một hình và một màu.
 * Truyền `look` để dựng đúng kiểu người dùng chọn (hình hoặc chữ, màu, hình độc lập).
 */
export default function GeneratedAvatar({ seed, name, look = null, alt = '', className = '' }: GeneratedAvatarProps) {
    const identity = look ? avatarLookValue(look) : resolveAvatarIdentity(seed, name);
    const colors = look ? avatarLookColors(look) : null;
    const colorVariables = colors
        ? ({ '--avatar-background': colors.background, '--avatar-foreground': colors.foreground } as CSSProperties)
        : undefined;

    return (
        <span
            role="img"
            aria-label={alt}
            data-generated-avatar={identity}
            style={colorVariables}
            className={`block size-full overflow-hidden select-none ${className}`.trim()}
        >
            <span className={look ? `${FILL_FRAME_CLASS} ${LOOK_COLOR_CLASS}` : FILL_FRAME_CLASS}>
                <Avvvatars
                    value={identity}
                    style={look?.style ?? 'shape'}
                    displayValue={look?.style === 'character' ? look.text || '\u00A0' : undefined}
                    size={AVATAR_BASE_SIZE}
                    radius={0}
                />
            </span>
        </span>
    );
}
