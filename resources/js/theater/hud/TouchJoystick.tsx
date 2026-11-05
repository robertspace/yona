import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';

import { t } from '../../i18n';

interface TouchJoystickProps {
    // x sang phải, y tiến về phía trước; độ dài 0..1. Thả tay thì (0, 0).
    onSteer: (x: number, y: number) => void;
}

const BASE_SIZE_PX = 112;
const KNOB_SIZE_PX = 48;
const TRAVEL_PX = (BASE_SIZE_PX - KNOB_SIZE_PX) / 2;

// Cần điều khiển trên điện thoại: giữ và kéo núm để đi theo hướng máy quay đang nhìn.
export default function TouchJoystick({ onSteer }: TouchJoystickProps) {
    const baseRef = useRef<HTMLDivElement>(null);
    const [knob, setKnob] = useState({ x: 0, y: 0 });
    const activePointer = useRef<number | null>(null);

    const follow = (event: PointerEvent<HTMLDivElement>) => {
        const base = baseRef.current?.getBoundingClientRect();
        if (!base) return;
        let x = event.clientX - (base.left + base.width / 2);
        let y = event.clientY - (base.top + base.height / 2);
        const distance = Math.hypot(x, y);
        if (distance > TRAVEL_PX) {
            x = (x / distance) * TRAVEL_PX;
            y = (y / distance) * TRAVEL_PX;
        }
        setKnob({ x, y });
        onSteer(x / TRAVEL_PX, -y / TRAVEL_PX);
    };

    const release = () => {
        activePointer.current = null;
        setKnob({ x: 0, y: 0 });
        onSteer(0, 0);
    };

    return (
        <div
            ref={baseRef}
            role="application"
            aria-label={t('THEATER.ROOM.JOYSTICK')}
            className="pointer-events-auto relative touch-none select-none rounded-full border border-n-alpha-3 bg-[rgba(0,0,0,0.35)] backdrop-blur"
            style={{ width: BASE_SIZE_PX, height: BASE_SIZE_PX }}
            onPointerDown={event => {
                activePointer.current = event.pointerId;
                event.currentTarget.setPointerCapture(event.pointerId);
                follow(event);
            }}
            onPointerMove={event => event.pointerId === activePointer.current && follow(event)}
            onPointerUp={release}
            onPointerCancel={release}
        >
            <span
                className="absolute rounded-full bg-n-slate-12/80 shadow-overlay"
                style={{
                    width: KNOB_SIZE_PX,
                    height: KNOB_SIZE_PX,
                    left: (BASE_SIZE_PX - KNOB_SIZE_PX) / 2 - 1,
                    top: (BASE_SIZE_PX - KNOB_SIZE_PX) / 2 - 1,
                    transform: `translate(${knob.x}px, ${knob.y}px)`,
                }}
                aria-hidden
            />
        </div>
    );
}
