import Avvvatars from 'avvvatars-react';

import { resolveAvatarIdentity } from './avatarSeed';

// Avvvatars dựng hình theo kích thước cố định; dựng ở cỡ này rồi để CSS kéo cho đầy nơi chứa.
export const AVATAR_BASE_SIZE = 100;

// Thân và hình của thư viện đều theo px: ép đầy khung, hình chiếm nửa thân. Khung bo góc của nơi chứa cắt ra đúng dáng.
const FILL_FRAME_CLASS = 'block size-full [&>div]:!size-full [&>div]:!rounded-none [&_span]:!size-1/2 [&_svg]:!size-full';

interface GeneratedAvatarProps {
    // Định danh bền dựng bằng avatarSeed(); thiếu thì dựng theo tên.
    seed?: string;
    name?: string | null;
    alt?: string;
    className?: string;
}

/**
 * Avatar hình khối tất định cho chủ thể chưa có ảnh (thư viện avvvatars, kiểu `shape`):
 * cùng định danh luôn ra cùng một hình và một màu.
 */
export default function GeneratedAvatar({ seed, name, alt = '', className = '' }: GeneratedAvatarProps) {
    const identity = resolveAvatarIdentity(seed, name);

    return (
        <span
            role="img"
            aria-label={alt}
            data-generated-avatar={identity}
            className={`block size-full overflow-hidden select-none ${className}`.trim()}
        >
            <span className={FILL_FRAME_CLASS}>
                <Avvvatars value={identity} style="shape" size={AVATAR_BASE_SIZE} radius={0} />
            </span>
        </span>
    );
}
