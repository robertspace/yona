import { useEffect, useState } from 'react';

// Vết nứt trên kính màn hình khi mình siêu nhảy vọt khỏi phòng, như vừa đâm thủng màn hình.
// Hiện lúc nhân vật vừa ra khỏi khung hình rồi mờ dần; không chặn thao tác bên dưới.
const APPEAR_DELAY_MS = 550;
const VISIBLE_MS = 2600;
const CRACK_LINES = 14;

function crackPaths(seed: number): string[] {
    let state = seed % 2147483647 || 1;
    const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
    const paths: string[] = [];
    for (let line = 0; line < CRACK_LINES; line++) {
        const angle = (line / CRACK_LINES) * Math.PI * 2 + random() * 0.3;
        let x = 500;
        let y = 120;
        let path = `M ${x} ${y}`;
        const steps = 4 + Math.floor(random() * 4);
        for (let step = 0; step < steps; step++) {
            const length = 40 + random() * 110;
            const bend = angle + (random() - 0.5) * 0.7;
            x += Math.cos(bend) * length;
            y += Math.sin(bend) * length * 0.8;
            path += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
        }
        paths.push(path);
    }
    for (let ring = 1; ring <= 3; ring++) {
        const radius = ring * 55 + random() * 20;
        let path = '';
        for (let point = 0; point <= 12; point++) {
            const angle = (point / 12) * Math.PI * 2;
            const wobble = radius * (0.85 + random() * 0.3);
            path += `${point === 0 ? 'M' : 'L'} ${(500 + Math.cos(angle) * wobble).toFixed(1)} ${(120 + Math.sin(angle) * wobble * 0.8).toFixed(1)} `;
        }
        paths.push(path);
    }
    return paths;
}

export default function ScreenCrack({ at }: { at: number }) {
    const [phase, setPhase] = useState<'waiting' | 'shown' | 'fading' | 'gone'>('waiting');

    useEffect(() => {
        setPhase('waiting');
        const timers = [
            window.setTimeout(() => setPhase('shown'), APPEAR_DELAY_MS),
            window.setTimeout(() => setPhase('fading'), APPEAR_DELAY_MS + VISIBLE_MS),
            window.setTimeout(() => setPhase('gone'), APPEAR_DELAY_MS + VISIBLE_MS + 700),
        ];
        return () => timers.forEach(timer => window.clearTimeout(timer));
    }, [at]);

    if (phase === 'waiting' || phase === 'gone') return null;
    return (
        <svg
            viewBox="0 0 1000 700"
            preserveAspectRatio="xMidYMin slice"
            aria-hidden
            className={`pointer-events-none absolute inset-0 size-full transition-opacity duration-700 ${phase === 'fading' ? 'opacity-0' : 'opacity-100'}`}
        >
            <radialGradient id="screen-crack-glare" cx="50%" cy="17%" r="35%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>
            <rect width="1000" height="700" fill="url(#screen-crack-glare)" />
            <circle cx="500" cy="120" r="22" fill="#000000" fillOpacity="0.85" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="2" />
            {crackPaths(at).map((path, index) => (
                <path key={index} d={path} fill="none" stroke="#ffffff" strokeOpacity={0.85} strokeWidth={index < CRACK_LINES ? 2.2 : 1.4} strokeLinejoin="round" />
            ))}
        </svg>
    );
}
