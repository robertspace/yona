import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import GeneratedAvatar from './GeneratedAvatar';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const SHAPE_INSET_PERCENT = 25;
const SHAPE_SPAN_PERCENT = 50;

// Bản tĩnh của avatar cho nơi chỉ nhận ảnh (trình xem phóng to, ảnh chụp đoạn chat): dựng avatar thật ở ngoài màn hình
// rồi đọc màu nền và hình ra thành SVG, nên luôn cùng hình, cùng màu với avatar nhỏ của chủ thể đó.
export function generatedAvatarUri(identity: string): string {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-9999px;top:0;width:100px;height:100px';
    document.body.appendChild(host);
    const root = createRoot(host);

    try {
        flushSync(() => root.render(createElement(GeneratedAvatar, { name: identity })));

        const background = getComputedStyle(host.querySelector('div') as HTMLElement).backgroundColor;
        const shapeHolder = host.querySelector('svg')?.parentElement as HTMLElement;
        const shape = shapeHolder.querySelector('svg') as SVGSVGElement;
        const shapeColor = getComputedStyle(shapeHolder).color;

        const placed = shape.cloneNode(true) as SVGSVGElement;
        placed.setAttribute('x', `${SHAPE_INSET_PERCENT}%`);
        placed.setAttribute('y', `${SHAPE_INSET_PERCENT}%`);
        placed.setAttribute('width', `${SHAPE_SPAN_PERCENT}%`);
        placed.setAttribute('height', `${SHAPE_SPAN_PERCENT}%`);
        placed.setAttribute('color', shapeColor);

        const svg = `<svg xmlns="${SVG_NAMESPACE}" viewBox="0 0 100 100"><rect width="100" height="100" fill="${background}"/>${placed.outerHTML}</svg>`;

        return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    } finally {
        root.unmount();
        host.remove();
    }
}
