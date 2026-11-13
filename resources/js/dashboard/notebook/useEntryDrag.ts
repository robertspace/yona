import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

// Dời một mục trên lịch bằng kéo: bao nhiêu ngày, bao nhiêu phút; `resize` = kéo mép dưới đổi thời lượng.
export interface DragDelta {
    days: number;
    minutes: number;
    resize: boolean;
}

interface Point {
    x: number;
    y: number;
}

// Chuột phải kéo quá ngưỡng mới thành kéo (cú bấm thường vẫn mở thẻ xem nhanh); cảm ứng phải nhấn giữ
// để cử chỉ vuốt vẫn cuộn lịch như bình thường.
const MOUSE_DRAG_THRESHOLD_PX = 4;
const TOUCH_HOLD_MS = 350;
const TOUCH_SLOP_PX = 8;

// Cú bấm sinh ra từ lần thả có thể tới ở lượt sự kiện sau; chỉ nuốt cú bấm trong khoảng ngắn này.
const SWALLOW_CLICK_MS = 300;

const isMoved = (delta: DragDelta | null) => Boolean(delta && (delta.days !== 0 || delta.minutes !== 0));

/**
 * Kéo-thả một mục: trả về tay cầm cho thân mục và mép dưới, cùng độ dời đang kéo để vẽ bóng mục.
 * Thả ra thì gọi `onDrop`; độ dời giữ nguyên tới khi mục được nạp lại ở chỗ mới (`version` đổi)
 * hoặc `onDrop` báo thất bại, để mục không nháy về chỗ cũ trong lúc chờ lưu.
 */
export default function useEntryDrag({
    enabled,
    version,
    resolve,
    onDrop,
}: {
    enabled: boolean;
    version: string;
    resolve: (from: Point, to: Point, resize: boolean) => Omit<DragDelta, 'resize'>;
    onDrop: (delta: DragDelta) => Promise<boolean>;
}) {
    const [delta, setDelta] = useState<DragDelta | null>(null);
    const [dragging, setDragging] = useState(false);
    const resolveRef = useRef(resolve);
    resolveRef.current = resolve;
    const onDropRef = useRef(onDrop);
    onDropRef.current = onDrop;

    useEffect(() => setDelta(null), [version]);

    const begin = useCallback(
        (event: ReactPointerEvent, resize: boolean) => {
            if (!enabled || event.button !== 0) return;
            event.stopPropagation();
            // Chuột kéo không bôi đen chữ của thẻ; cú bấm thường vẫn tới được thẻ.
            if (event.pointerType === 'mouse') event.preventDefault();
            const from = { x: event.clientX, y: event.clientY };
            const isTouch = event.pointerType !== 'mouse';
            let active = !isTouch;
            let started = false;
            let latest: DragDelta | null = null;
            const holdTimer = isTouch
                ? window.setTimeout(() => {
                      active = true;
                      started = true;
                      setDragging(true);
                      navigator.vibrate?.(10);
                  }, TOUCH_HOLD_MS)
                : 0;

            // Đang kéo bằng cảm ứng thì chặn cuộn trang; listener không thụ động mới chặn được.
            const blockScroll = (touch: TouchEvent) => {
                if (active) touch.preventDefault();
            };

            const move = (moveEvent: PointerEvent) => {
                const distance = Math.hypot(moveEvent.clientX - from.x, moveEvent.clientY - from.y);
                if (!active) {
                    if (distance > TOUCH_SLOP_PX) cleanup();

                    return;
                }
                if (!started) {
                    if (distance < MOUSE_DRAG_THRESHOLD_PX) return;
                    started = true;
                    setDragging(true);
                }
                latest = { ...resolveRef.current(from, { x: moveEvent.clientX, y: moveEvent.clientY }, resize), resize };
                setDelta(latest);
            };

            const end = () => {
                const dropped = started ? latest : null;
                cleanup();
                if (!started) return;
                // Cú thả không được tính là cú bấm mở thẻ xem nhanh hay tạo ghi chú mới.
                window.addEventListener('click', swallowClick, { capture: true, once: true });
                window.setTimeout(() => window.removeEventListener('click', swallowClick, { capture: true }), SWALLOW_CLICK_MS);
                if (!dropped || !isMoved(dropped)) {
                    setDelta(null);

                    return;
                }
                onDropRef.current(dropped).then(saved => {
                    if (!saved) setDelta(null);
                });
            };

            const swallowClick = (click: MouseEvent) => {
                click.stopPropagation();
                click.preventDefault();
            };

            const cleanup = () => {
                window.clearTimeout(holdTimer);
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', end);
                window.removeEventListener('pointercancel', cancel);
                window.removeEventListener('touchmove', blockScroll);
                setDragging(false);
            };

            const cancel = () => {
                cleanup();
                setDelta(null);
            };

            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', end);
            window.addEventListener('pointercancel', cancel);
            window.addEventListener('touchmove', blockScroll, { passive: false });
        },
        [enabled],
    );

    return {
        delta,
        dragging,
        bodyHandlers: { onPointerDown: (event: ReactPointerEvent) => begin(event, false) },
        resizeHandlers: { onPointerDown: (event: ReactPointerEvent) => begin(event, true) },
    };
}
