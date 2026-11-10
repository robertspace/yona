import { createElement } from 'react';
import type { ComponentProps } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import GeneratedAvatar, { AVATAR_BASE_SIZE } from './GeneratedAvatar';
import type { AvatarLook } from './avatarLook';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const SHAPE_INSET_PERCENT = 25;
const SHAPE_SPAN_PERCENT = 50;
const CHARACTER_FONT_FAMILY = '-apple-system, BlinkMacSystemFont, Inter, Segoe UI, Roboto, sans-serif';
const CHARACTER_FONT_WEIGHT = 500;
const CHARACTER_FONT_RATIO = 0.37;
const EXPORT_SIDE_PX = 512;

function escapeXml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Dựng avatar thật ở ngoài màn hình rồi đọc màu nền, hình và chữ ra thành SVG: nơi chỉ nhận ảnh (trình xem phóng to,
// ảnh chụp đoạn chat, ảnh tải lên) luôn cùng hình, cùng màu với avatar nhỏ.
function renderAvatarSvg(props: ComponentProps<typeof GeneratedAvatar>): string {
    const host = document.createElement('div');
    host.style.cssText = `position:fixed;left:-9999px;top:0;width:${AVATAR_BASE_SIZE}px;height:${AVATAR_BASE_SIZE}px`;
    document.body.appendChild(host);
    const root = createRoot(host);

    try {
        flushSync(() => root.render(createElement(GeneratedAvatar, props)));

        const background = getComputedStyle(host.querySelector('div') as HTMLElement).backgroundColor;
        const text = host.querySelector('p');
        const shapeHolder = host.querySelector('svg')?.parentElement;
        const frame = `<rect width="100" height="100" fill="${background}"/>`;

        if (text) {
            const color = getComputedStyle(text).color;

            return `<svg xmlns="${SVG_NAMESPACE}" viewBox="0 0 100 100">${frame}<text x="50" y="50" text-anchor="middle" dominant-baseline="central" font-family="${CHARACTER_FONT_FAMILY}" font-weight="${CHARACTER_FONT_WEIGHT}" font-size="${CHARACTER_FONT_RATIO * 100}" fill="${color}">${escapeXml(text.textContent?.trim().toUpperCase() ?? '')}</text></svg>`;
        }

        const placed = (shapeHolder?.querySelector('svg') as SVGSVGElement).cloneNode(true) as SVGSVGElement;
        placed.setAttribute('x', `${SHAPE_INSET_PERCENT}%`);
        placed.setAttribute('y', `${SHAPE_INSET_PERCENT}%`);
        placed.setAttribute('width', `${SHAPE_SPAN_PERCENT}%`);
        placed.setAttribute('height', `${SHAPE_SPAN_PERCENT}%`);
        placed.setAttribute('color', getComputedStyle(shapeHolder as HTMLElement).color);

        return `<svg xmlns="${SVG_NAMESPACE}" viewBox="0 0 100 100">${frame}${placed.outerHTML}</svg>`;
    } finally {
        root.unmount();
        host.remove();
    }
}

function svgDataUri(svg: string): string {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function generatedAvatarUri(identity: string, look: AvatarLook | null = null): string {
    return svgDataUri(renderAvatarSvg({ name: identity, look }));
}

// Ảnh PNG vuông của avatar tự chọn, để tải lên như ảnh đại diện: avatar đi mọi nơi (người khác, nhóm, thông báo) bằng đường ảnh sẵn có.
export async function avatarLookBlob(look: AvatarLook): Promise<Blob> {
    const image = new Image();
    image.src = generatedAvatarUri('', look);
    await image.decode();

    const canvas = document.createElement('canvas');
    canvas.width = EXPORT_SIDE_PX;
    canvas.height = EXPORT_SIDE_PX;
    canvas.getContext('2d')?.drawImage(image, 0, 0, EXPORT_SIDE_PX, EXPORT_SIDE_PX);

    return new Promise((resolve, reject) =>
        canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Could not encode avatar'))), 'image/png'),
    );
}
