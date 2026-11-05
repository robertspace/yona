import { useCallback, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, PointerEvent } from 'react';

export type MiniWindowCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

const STORAGE_KEY = 'theater.miniCorner';
const DEFAULT_CORNER: MiniWindowCorner = 'bottom-right';
const DRAG_THRESHOLD_PX = 6;

// Điện thoại chừa thanh menu dưới (bottom-20); máy tính sát góc.
export const MINI_WINDOW_CORNER_CLASSES: Record<MiniWindowCorner, string> = {
    'top-left': 'top-3 left-3 md:top-4 md:left-4',
    'top-right': 'top-3 right-3 md:top-4 md:right-4',
    'bottom-left': 'bottom-20 left-3 md:bottom-4 md:left-4',
    'bottom-right': 'bottom-20 right-3 md:bottom-4 md:right-4',
};

const isCorner = (value: unknown): value is MiniWindowCorner => typeof value === 'string' && value in MINI_WINDOW_CORNER_CLASSES;

function storedCorner(): MiniWindowCorner {
    try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        return isCorner(saved) ? saved : DEFAULT_CORNER;
    } catch {
        return DEFAULT_CORNER;
    }
}

function rememberCorner(corner: MiniWindowCorner) {
    try {
        window.localStorage.setItem(STORAGE_KEY, corner);
    } catch {
        // Trình duyệt chặn bộ nhớ: lần sau cửa sổ về góc mặc định.
    }
}

function nearestCorner(rect: DOMRect): MiniWindowCorner {
    const vertical = rect.top + rect.height / 2 < window.innerHeight / 2 ? 'top' : 'bottom';
    const horizontal = rect.left + rect.width / 2 < window.innerWidth / 2 ? 'left' : 'right';
    return `${vertical}-${horizontal}`;
}

/** Kéo cửa sổ rạp thu nhỏ đi bất kỳ đâu, thả ra thì bám vào góc gần nhất và nhớ góc đó cho lần sau. */
export function useMiniWindowDrag() {
    const [corner, setCorner] = useState<MiniWindowCorner>(storedCorner);
    const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);
    const start = useRef<{ x: number; y: number; pointerId: number } | null>(null);
    const moved = useRef(false);

    const onPointerDown = useCallback((event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0) return;
        start.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
        moved.current = false;
    }, []);

    const onPointerMove = useCallback((event: PointerEvent<HTMLElement>) => {
        const origin = start.current;
        if (!origin || origin.pointerId !== event.pointerId) return;
        const x = event.clientX - origin.x;
        const y = event.clientY - origin.y;
        if (!moved.current) {
            if (Math.hypot(x, y) < DRAG_THRESHOLD_PX) return;
            moved.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
        }
        setOffset({ x, y });
    }, []);

    const onPointerUp = useCallback((event: PointerEvent<HTMLElement>) => {
        if (!start.current || start.current.pointerId !== event.pointerId) return;
        start.current = null;
        if (!moved.current) return;
        const next = nearestCorner(event.currentTarget.getBoundingClientRect());
        setCorner(next);
        rememberCorner(next);
        setOffset(null);
    }, []);

    // Thả tay sau khi kéo không tính là bấm vào nút bên dưới.
    const onClickCapture = useCallback((event: MouseEvent<HTMLElement>) => {
        if (!moved.current) return;
        moved.current = false;
        event.stopPropagation();
        event.preventDefault();
    }, []);

    const style: CSSProperties | undefined = offset ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : undefined;

    return {
        cornerClass: MINI_WINDOW_CORNER_CLASSES[corner],
        isDragging: offset !== null,
        style,
        handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onClickCapture },
    };
}
