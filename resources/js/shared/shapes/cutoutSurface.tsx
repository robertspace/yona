import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';

// Hình thẻ khoét một khấc vuông ở một góc, hai mép nối bằng đường cong mềm (thẻ chỉ số bên admin,
// thẻ ghi chú trên lịch). Nơi dùng truyền bán kính và cỡ khấc theo bộ token của mình.
export const CUTOUT_CORNERS = ['top-right', 'bottom-right', 'bottom-left', 'top-left'] as const;
export type CutoutCorner = (typeof CUTOUT_CORNERS)[number];

export interface CutoutOptions {
    radius: number;
    cutoutSize: number;
    // Khấc không cao quá tỉ lệ này của thẻ.
    maxCutoutHeightRatio?: number;
    // Góc trong của khấc (chỗ ôm biểu tượng) vẽ bằng cung tròn bán kính này, và đường nối khấc vào mép
    // thẻ bo theo `filletRadius`. Không truyền thì giữ hình mặc định (đường cong bậc hai, cùng bán kính).
    notchCornerRadius?: number;
    filletRadius?: number;
}

const HIDDEN_GEOMETRY_STYLE: CSSProperties = { position: 'absolute', width: 0, height: 0, pointerEvents: 'none' };

// Đường viền vẽ cho góc trên phải; các góc khác lật bằng transform.
function cutoutPath(width: number, height: number, options: CutoutOptions): string {
    const { radius: baseRadius, cutoutSize, maxCutoutHeightRatio = 1 / 3, notchCornerRadius } = options;
    const radius = Math.min(baseRadius, width / 4, height / 4);
    const notch = Math.min(cutoutSize, width / 3, height * maxCutoutHeightRatio);
    if (notchCornerRadius !== undefined) return roundNotchPath(width, height, radius, notch, notchCornerRadius, options.filletRadius ?? radius);

    const innerRadius = Math.min(radius, notch / 2);
    const rightRadius = Math.min(radius, notch - innerRadius);
    return [
        `M ${radius} 0`,
        `H ${width - notch - innerRadius}`,
        `Q ${width - notch} 0 ${width - notch} ${innerRadius}`,
        `V ${notch - innerRadius}`,
        `Q ${width - notch} ${notch} ${width - notch + innerRadius} ${notch}`,
        `H ${width - rightRadius}`,
        `Q ${width} ${notch} ${width} ${notch + rightRadius}`,
        `V ${height - radius}`,
        `Q ${width} ${height} ${width - radius} ${height}`,
        `H ${radius}`,
        `Q 0 ${height} 0 ${height - radius}`,
        `V ${radius}`,
        `Q 0 0 ${radius} 0 Z`,
    ].join(' ');
}

// Khấc có góc trong là cung tròn: mép trên → bo nối → xuống mép khấc → cung tròn ôm biểu tượng →
// sang mép dưới khấc → bo nối vào mép phải. Bán kính được thu lại để các đoạn thẳng không âm.
function roundNotchPath(width: number, height: number, radius: number, notch: number, cornerRadius: number, filletRadius: number): string {
    const fillet = Math.min(filletRadius, notch / 2);
    const corner = Math.min(cornerRadius, notch - fillet);
    const notchLeft = width - notch;
    return [
        `M ${radius} 0`,
        `H ${notchLeft - fillet}`,
        `Q ${notchLeft} 0 ${notchLeft} ${fillet}`,
        `V ${notch - corner}`,
        `A ${corner} ${corner} 0 0 0 ${notchLeft + corner} ${notch}`,
        `H ${width - fillet}`,
        `Q ${width} ${notch} ${width} ${notch + fillet}`,
        `V ${height - radius}`,
        `Q ${width} ${height} ${width - radius} ${height}`,
        `H ${radius}`,
        `Q 0 ${height} 0 ${height - radius}`,
        `V ${radius}`,
        `Q 0 0 ${radius} 0 Z`,
    ].join(' ');
}

// Cỡ khấc thực tế sau khi giới hạn theo kích thước thẻ, để đặt biểu tượng vào đúng khấc.
export function cutoutNotchSize(width: number, height: number, { cutoutSize, maxCutoutHeightRatio = 1 / 3 }: CutoutOptions): number {
    return Math.min(cutoutSize, width / 3, height * maxCutoutHeightRatio);
}

/**
 * Đo phần tử gốc và trả về clip-path cho lớp nền của nó. `rootRef` gắn vào phần tử có kích thước của thẻ,
 * `geometry` đặt ở bất kỳ đâu bên trong, `surfaceStyle` gắn vào lớp nền cần khoét.
 */
export function useCutoutSurface<TElement extends HTMLElement>(
    corner: CutoutCorner,
    options: CutoutOptions,
    externalRef?: RefObject<TElement | null>,
) {
    const clipId = useId();
    const ownRef = useRef<TElement>(null);
    const rootRef = externalRef ?? ownRef;
    const [bounds, setBounds] = useState({ width: 0, height: 0 });

    useLayoutEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        const observer = new ResizeObserver(([entry]) => {
            const box = entry.borderBoxSize?.[0];
            const width = box?.inlineSize ?? root.clientWidth;
            const height = box?.blockSize ?? root.clientHeight;
            setBounds(current => (current.width === width && current.height === height ? current : { width, height }));
        });
        observer.observe(root);
        return () => observer.disconnect();
    }, [rootRef]);

    const transforms: Record<CutoutCorner, string | undefined> = {
        'top-right': undefined,
        'top-left': `translate(${bounds.width} 0) scale(-1 1)`,
        'bottom-right': `translate(0 ${bounds.height}) scale(1 -1)`,
        'bottom-left': `translate(${bounds.width} ${bounds.height}) scale(-1 -1)`,
    };

    return {
        rootRef,
        bounds,
        geometry: (
            <svg className="shaped-card-geometry" style={HIDDEN_GEOMETRY_STYLE} aria-hidden="true" focusable="false">
                <defs>
                    <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
                        <path d={cutoutPath(bounds.width, bounds.height, options)} transform={transforms[corner]} />
                    </clipPath>
                </defs>
            </svg>
        ),
        surfaceStyle: bounds.width ? ({ clipPath: `url(#${clipId})` } as CSSProperties) : undefined,
    };
}
