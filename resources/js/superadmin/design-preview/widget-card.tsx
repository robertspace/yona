import { useId } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@admin/components/ui/card';
import { CUTOUT_CORNERS, useCutoutSurface } from 'shared/shapes/cutoutSurface';
import type { CutoutCorner } from 'shared/shapes/cutoutSurface';
import { dimensionTokens } from './tokens';

const cutoutCorners = CUTOUT_CORNERS;
export type CardCutout = CutoutCorner;

export function cardCutout(seed: string): CardCutout {
    const identityHash = Array.from(seed).reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) >>> 0, 0);
    return cutoutCorners[identityHash % cutoutCorners.length];
}

// Hình khấc dùng chung ở shared/shapes; thẻ admin chỉ cấp bán kính và cỡ khấc theo token của mình.
export function useCardSurface<TElement extends HTMLElement>(
    corner: CardCutout,
    {
        cutoutSize = Number.parseFloat(dimensionTokens['card-cutout-size']),
        maxCutoutHeightRatio = 1 / 3,
    }: { cutoutSize?: number; maxCutoutHeightRatio?: number } = {},
) {
    return useCutoutSurface<TElement>(corner, {
        radius: Number.parseFloat(dimensionTokens['panel-radius']),
        cutoutSize,
        maxCutoutHeightRatio,
    });
}

export function WidgetCard({
    title,
    description,
    children,
    footer,
    action,
    seed,
    appearance = 'surface',
    className = '',
    headingId,
    cutoutSize,
}: {
    title: string;
    description?: string;
    children: ReactNode;
    footer?: ReactNode;
    action?: ReactNode;
    seed: string;
    appearance?: 'surface' | 'highlight';
    className?: string;
    headingId?: string;
    cutoutSize?: number;
}) {
    const generatedId = useId();
    const titleId = headingId ?? generatedId;
    const corner = cardCutout(seed);
    const surface = useCardSurface<HTMLDivElement>(corner, { cutoutSize });

    return (
        <Card
            ref={surface.rootRef}
            role="region"
            aria-labelledby={titleId}
            className={`shaped-card ${className}`}
            style={cutoutSize === undefined ? undefined : { '--preview-card-cutout-size': `${cutoutSize}px` } as CSSProperties}
            data-cutout={corner}
            data-appearance={appearance}
        >
            {surface.geometry}
            <div className="shaped-card-surface" aria-hidden="true" style={surface.surfaceStyle} />
            {action && <div className="shaped-card-action">{action}</div>}
            <CardHeader className="shaped-card-header">
                <CardTitle id={titleId} role="heading" aria-level={2}>{title}</CardTitle>
                {description && <CardDescription>{description}</CardDescription>}
            </CardHeader>
            <CardContent className="shaped-card-content">{children}</CardContent>
            {footer && <CardFooter className="shaped-card-footer">{footer}</CardFooter>}
        </Card>
    );
}
