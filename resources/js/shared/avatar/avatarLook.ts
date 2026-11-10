import {
    AVATAR_BACKGROUND_COLORS,
    AVATAR_SHAPE_COLORS,
    AVATAR_TEXT_COLORS,
    AVATAR_VALUE_BY_SHAPE,
} from './avatarLookTable';

export type AvatarLookStyle = 'shape' | 'character';

// Kiểu avatar người dùng tự chọn: kiểu (hình/chữ), chữ hiển thị, màu (0..19) và hình (1..60) độc lập nhau.
export interface AvatarLook {
    style: AvatarLookStyle;
    text: string;
    color: number;
    shape: number;
}

export const AVATAR_COLOR_COUNT = AVATAR_BACKGROUND_COLORS.length;
export const AVATAR_SHAPE_COUNT = AVATAR_VALUE_BY_SHAPE.length;
export const AVATAR_TEXT_MAX_LENGTH = 2;

const SHAPES_PER_COLOR = AVATAR_SHAPE_COUNT / AVATAR_COLOR_COUNT;

export function avatarLookValue(look: AvatarLook): string {
    return AVATAR_VALUE_BY_SHAPE[look.shape - 1] ?? AVATAR_VALUE_BY_SHAPE[0];
}

export function avatarLookColors(look: AvatarLook): { background: string; foreground: string } {
    const palette = look.style === 'character' ? AVATAR_TEXT_COLORS : AVATAR_SHAPE_COLORS;

    return { background: `#${AVATAR_BACKGROUND_COLORS[look.color]}`, foreground: `#${palette[look.color]}` };
}

// Màu thư viện vốn đi cặp với hình; dùng làm màu gợi ý khi đổi hình.
export function naturalColorOfShape(shape: number): number {
    return Math.floor((shape - 1) / SHAPES_PER_COLOR);
}

export function avatarInitials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);
    const letters = words.length > 1 ? [words[0], words[words.length - 1]].map(word => Array.from(word)[0]) : Array.from(words[0] ?? '').slice(0, AVATAR_TEXT_MAX_LENGTH);

    return letters.join('').toUpperCase();
}

export function randomAvatarLook(name: string, style: AvatarLookStyle = 'shape'): AvatarLook {
    const shape = Math.floor(Math.random() * AVATAR_SHAPE_COUNT) + 1;

    return { style, text: avatarInitials(name), color: naturalColorOfShape(shape), shape };
}
