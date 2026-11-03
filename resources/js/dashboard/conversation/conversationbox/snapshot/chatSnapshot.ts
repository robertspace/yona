import { generatedAvatarUri } from 'shared/avatar/generatedAvatarUri';
import { resolveAvatarIdentity } from 'shared/avatar/avatarSeed';

// Vẽ một đoạn chat thành ảnh PNG bằng canvas: không chụp DOM, nên ảnh không phụ thuộc
// cỡ màn, theme đang bật hay ảnh nền khung chat, và không cần thư viện nào.

export type SnapshotTheme = 'light' | 'dark';

export interface SnapshotEntry {
    side: 'left' | 'right';
    // Gộp các tin liền nhau của cùng một người: chỉ tin cuối cụm có avatar.
    senderKey: string;
    senderName: string;
    avatarSrc: string;
    avatarSeed: string | undefined;
    text: string;
    imageUrls: string[];
    isSticker: boolean;
    fileNames: string[];
    createdAt: number;
}

export interface SnapshotScene {
    title: string;
    subtitle: string;
    avatarSrc: string;
    avatarSeed: string | undefined;
    showSenderNames: boolean;
    entries: SnapshotEntry[];
    footer: string;
    imageFallback: string;
}

interface Palette {
    backdropFrom: string;
    backdropTo: string;
    card: string;
    divider: string;
    title: string;
    muted: string;
    incomingBubble: string;
    incomingBorder: string;
    incomingText: string;
    outgoingBubble: string;
    outgoingText: string;
    placeholder: string;
    footer: string;
}

// Bong bóng lấy đúng màu của khung chat (solid-blue, solid-1, border-weak ở hai theme) để ảnh nhìn như app.
const PALETTES: Record<SnapshotTheme, Palette> = {
    light: {
        backdropFrom: '#dbeafe',
        backdropTo: '#f5d0fe',
        card: '#ffffff',
        divider: '#eef0f3',
        title: '#1c2024',
        muted: '#80838d',
        incomingBubble: '#ffffff',
        incomingBorder: '#e4e4e7',
        incomingText: '#1c2024',
        outgoingBubble: '#daecff',
        outgoingText: '#1c2024',
        placeholder: '#e4e4e9',
        footer: '#3b3f52',
    },
    dark: {
        backdropFrom: '#0f172a',
        backdropTo: '#3b0764',
        card: '#18191b',
        divider: '#2b2d31',
        title: '#edeef0',
        muted: '#9b9ba5',
        incomingBubble: '#1d1e24',
        incomingBorder: '#2b2d33',
        incomingText: '#edeef0',
        outgoingBubble: '#1f6fd6',
        outgoingText: '#ffffff',
        placeholder: '#3a3d43',
        footer: '#d8d9e0',
    },
};

const PIXEL_RATIO = 2;
const WIDTH = 440;
const BACKDROP_PADDING = 24;
const CARD_PADDING = 18;
const CARD_RADIUS = 22;
const HEADER_AVATAR = 40;
const MESSAGE_AVATAR = 28;
const AVATAR_GAP = 8;
const BUBBLE_MAX_WIDTH = 280;
const BUBBLE_PADDING_X = 13;
const BUBBLE_PADDING_Y = 9;
const BUBBLE_RADIUS = 18;
const FONT_SIZE = 15;
const LINE_HEIGHT = 21;
const NAME_SIZE = 12;
const CLUSTER_GAP = 12;
const MESSAGE_GAP = 3;
const IMAGE_MAX = 220;
const STICKER_SIZE = 96;
const FOOTER_HEIGHT = 34;
const MAX_TEXT_LENGTH = 600;

type Loaded = HTMLImageElement | null;

function fontFamily(): string {
    return getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
}

// Ảnh không cho đọc chéo nguồn (CORS) sẽ làm bẩn canvas và chặn xuất PNG: chỉ nhận
// ảnh tải được ở chế độ ẩn danh, còn lại rơi về hình thay thế.
// Đổi số tin hay màu là vẽ lại: ảnh đã tải giữ lại để lần vẽ sau không phải tải lại.
const loadedImages = new Map<string, Promise<Loaded>>();

function loadImage(src: string): Promise<Loaded> {
    if (!src) return Promise.resolve(null);

    const cached = loadedImages.get(src);
    if (cached) return cached;

    const loading = new Promise<Loaded>(resolve => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.decoding = 'async';
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = src;
    });
    loadedImages.set(src, loading);

    return loading;
}

function avatarFallbackUri(seed: string | undefined, name: string): string {
    return generatedAvatarUri(resolveAvatarIdentity(seed, name), MESSAGE_AVATAR * PIXEL_RATIO * 2);
}

async function loadAvatar(src: string, seed: string | undefined, name: string): Promise<Loaded> {
    return (await loadImage(src)) ?? loadImage(avatarFallbackUri(seed, name));
}

function cleanText(text: string): string {
    const normalized = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

    return normalized.length > MAX_TEXT_LENGTH ? `${normalized.slice(0, MAX_TEXT_LENGTH).trimEnd()}…` : normalized;
}

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const lines: string[] = [];

    for (const paragraph of text.split('\n')) {
        let line = '';
        for (const word of paragraph.split(/(\s+)/)) {
            const candidate = line + word;
            if (context.measureText(candidate).width <= maxWidth) {
                line = candidate;
                continue;
            }
            if (line.trim()) lines.push(line.trimEnd());
            line = word.trimStart();
            // Một từ dài hơn cả dòng (link, chuỗi số) thì bẻ theo ký tự.
            while (context.measureText(line).width > maxWidth) {
                let cut = line.length - 1;
                while (cut > 1 && context.measureText(line.slice(0, cut)).width > maxWidth) cut--;
                lines.push(line.slice(0, cut));
                line = line.slice(cut);
            }
        }
        lines.push(line.trimEnd());
    }

    return lines;
}

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + width, y, x + width, y + height, r);
    context.arcTo(x + width, y + height, x, y + height, r);
    context.arcTo(x, y + height, x, y, r);
    context.arcTo(x, y, x + width, y, r);
    context.closePath();
}

function drawCircleImage(context: CanvasRenderingContext2D, image: Loaded, x: number, y: number, size: number, fill: string): void {
    context.save();
    context.beginPath();
    context.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    context.closePath();
    context.clip();
    context.fillStyle = fill;
    context.fillRect(x, y, size, size);
    if (image) drawCover(context, image, x, y, size, size);
    context.restore();
}

function drawCover(context: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, width: number, height: number): void {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const sourceWidth = width / scale;
    const sourceHeight = height / scale;
    context.drawImage(
        image,
        (image.naturalWidth - sourceWidth) / 2,
        (image.naturalHeight - sourceHeight) / 2,
        sourceWidth,
        sourceHeight,
        x,
        y,
        width,
        height,
    );
}

function fittedSize(image: Loaded, isSticker: boolean): { width: number; height: number } {
    if (isSticker) return { width: STICKER_SIZE, height: STICKER_SIZE };
    if (!image) return { width: IMAGE_MAX * 0.6, height: IMAGE_MAX * 0.45 };

    const scale = Math.min(1, IMAGE_MAX / image.naturalWidth, IMAGE_MAX / image.naturalHeight);

    return { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) };
}

interface Block {
    kind: 'text' | 'image';
    width: number;
    height: number;
    lines?: string[];
    image?: Loaded;
    isSticker?: boolean;
}

interface LaidOutEntry {
    entry: SnapshotEntry;
    blocks: Block[];
    showName: boolean;
    showAvatar: boolean;
    gapBefore: number;
    height: number;
}

export async function renderChatSnapshot(scene: SnapshotScene, theme: SnapshotTheme): Promise<HTMLCanvasElement> {
    const palette = PALETTES[theme];
    const family = fontFamily();
    const textFont = `400 ${FONT_SIZE}px ${family}`;

    const measureCanvas = document.createElement('canvas').getContext('2d')!;
    measureCanvas.font = textFont;

    const [headerAvatar, ...entryAssets] = await Promise.all([
        loadAvatar(scene.avatarSrc, scene.avatarSeed, scene.title),
        ...scene.entries.map(async entry => ({
            avatar: entry.side === 'left' ? await loadAvatar(entry.avatarSrc, entry.avatarSeed, entry.senderName) : null,
            images: await Promise.all(entry.imageUrls.map(loadImage)),
        })),
    ]);

    const cardWidth = WIDTH - BACKDROP_PADDING * 2;
    const contentWidth = cardWidth - CARD_PADDING * 2;
    const bubbleTextWidth = Math.min(BUBBLE_MAX_WIDTH, contentWidth - MESSAGE_AVATAR - AVATAR_GAP) - BUBBLE_PADDING_X * 2;

    const laidOut: LaidOutEntry[] = scene.entries.map((entry, index) => {
        const previous = scene.entries[index - 1];
        const next = scene.entries[index + 1];
        const startsCluster = !previous || previous.senderKey !== entry.senderKey;
        const endsCluster = !next || next.senderKey !== entry.senderKey;
        const blocks: Block[] = [];

        entryAssets[index].images.forEach(image => {
            const size = fittedSize(image, entry.isSticker);
            blocks.push({ kind: 'image', ...size, image, isSticker: entry.isSticker });
        });

        const textParts = [entry.text, ...entry.fileNames.map(name => `📎 ${name}`)].filter(Boolean);
        if (textParts.length) {
            const lines = wrapText(measureCanvas, textParts.join('\n'), bubbleTextWidth);
            const widest = Math.max(...lines.map(line => measureCanvas.measureText(line).width));
            blocks.push({
                kind: 'text',
                lines,
                width: Math.ceil(widest) + BUBBLE_PADDING_X * 2,
                height: lines.length * LINE_HEIGHT + BUBBLE_PADDING_Y * 2,
            });
        }

        const showName = scene.showSenderNames && entry.side === 'left' && startsCluster;
        const blocksHeight = blocks.reduce((sum, block) => sum + block.height, 0) + Math.max(0, blocks.length - 1) * MESSAGE_GAP;

        return {
            entry,
            blocks,
            showName,
            showAvatar: entry.side === 'left' && endsCluster,
            gapBefore: index === 0 ? 0 : startsCluster ? CLUSTER_GAP : MESSAGE_GAP,
            height: blocksHeight + (showName ? NAME_SIZE + 6 : 0),
        };
    });

    const headerHeight = HEADER_AVATAR + CARD_PADDING;
    const messagesHeight = laidOut.reduce((sum, item) => sum + item.gapBefore + item.height, 0);
    const cardHeight = CARD_PADDING + headerHeight + CARD_PADDING + messagesHeight + CARD_PADDING;
    const height = BACKDROP_PADDING + cardHeight + FOOTER_HEIGHT;

    const canvas = document.createElement('canvas');
    canvas.width = WIDTH * PIXEL_RATIO;
    canvas.height = height * PIXEL_RATIO;
    const context = canvas.getContext('2d')!;
    context.scale(PIXEL_RATIO, PIXEL_RATIO);
    context.textBaseline = 'alphabetic';

    const backdrop = context.createLinearGradient(0, 0, WIDTH, height);
    backdrop.addColorStop(0, palette.backdropFrom);
    backdrop.addColorStop(1, palette.backdropTo);
    context.fillStyle = backdrop;
    context.fillRect(0, 0, WIDTH, height);

    const cardX = BACKDROP_PADDING;
    const cardY = BACKDROP_PADDING;
    context.save();
    context.shadowColor = 'rgba(15, 23, 42, 0.18)';
    context.shadowBlur = 24;
    context.shadowOffsetY = 8;
    roundedRect(context, cardX, cardY, cardWidth, cardHeight, CARD_RADIUS);
    context.fillStyle = palette.card;
    context.fill();
    context.restore();

    const left = cardX + CARD_PADDING;
    const right = cardX + cardWidth - CARD_PADDING;
    let y = cardY + CARD_PADDING;

    drawCircleImage(context, headerAvatar, left, y, HEADER_AVATAR, palette.placeholder);
    const titleX = left + HEADER_AVATAR + 12;
    const titleWidth = right - titleX;
    context.fillStyle = palette.title;
    context.font = `600 16px ${family}`;
    context.fillText(ellipsize(context, scene.title, titleWidth), titleX, y + 18);
    context.fillStyle = palette.muted;
    context.font = `400 12px ${family}`;
    context.fillText(ellipsize(context, scene.subtitle, titleWidth), titleX, y + 35);
    y += headerHeight;

    context.fillStyle = palette.divider;
    context.fillRect(cardX, y, cardWidth, 1);
    y += CARD_PADDING;

    for (const [index, item] of laidOut.entries()) {
        y += item.gapBefore;
        const isRight = item.entry.side === 'right';
        const bubbleLeft = left + MESSAGE_AVATAR + AVATAR_GAP;
        let blockY = y;

        if (item.showName) {
            context.fillStyle = palette.muted;
            context.font = `500 ${NAME_SIZE}px ${family}`;
            context.fillText(ellipsize(context, item.entry.senderName, BUBBLE_MAX_WIDTH), bubbleLeft + 4, blockY + NAME_SIZE);
            blockY += NAME_SIZE + 6;
        }

        for (const block of item.blocks) {
            const x = isRight ? right - block.width : bubbleLeft;
            if (block.kind === 'image') {
                drawImageBlock(context, block, x, blockY, palette, scene.imageFallback, family);
            } else {
                roundedRect(context, x, blockY, block.width, block.height, BUBBLE_RADIUS);
                context.fillStyle = isRight ? palette.outgoingBubble : palette.incomingBubble;
                context.fill();
                if (!isRight) {
                    context.strokeStyle = palette.incomingBorder;
                    context.lineWidth = 1;
                    context.stroke();
                }
                context.fillStyle = isRight ? palette.outgoingText : palette.incomingText;
                context.font = textFont;
                block.lines!.forEach((line, lineIndex) => {
                    context.fillText(line, x + BUBBLE_PADDING_X, blockY + BUBBLE_PADDING_Y + (lineIndex + 1) * LINE_HEIGHT - 5);
                });
            }
            blockY += block.height + MESSAGE_GAP;
        }

        if (item.showAvatar) {
            drawCircleImage(context, entryAssets[index].avatar, left, y + item.height - MESSAGE_AVATAR, MESSAGE_AVATAR, palette.placeholder);
        }
        y += item.height;
    }

    context.fillStyle = palette.footer;
    context.font = `500 12px ${family}`;
    context.textAlign = 'center';
    context.fillText(scene.footer, WIDTH / 2, height - FOOTER_HEIGHT / 2 + 4);

    return canvas;
}

function drawImageBlock(
    context: CanvasRenderingContext2D,
    block: Block,
    x: number,
    y: number,
    palette: Palette,
    fallbackLabel: string,
    family: string,
): void {
    if (block.image && block.isSticker) {
        context.drawImage(block.image, x, y, block.width, block.height);
        return;
    }

    context.save();
    roundedRect(context, x, y, block.width, block.height, 14);
    context.clip();
    context.fillStyle = palette.placeholder;
    context.fillRect(x, y, block.width, block.height);
    if (block.image) {
        drawCover(context, block.image, x, y, block.width, block.height);
    } else {
        context.fillStyle = palette.muted;
        context.font = `500 13px ${family}`;
        context.textAlign = 'center';
        context.fillText(fallbackLabel, x + block.width / 2, y + block.height / 2 + 4);
    }
    context.restore();
}

function ellipsize(context: CanvasRenderingContext2D, text: string, maxWidth: number): string {
    if (context.measureText(text).width <= maxWidth) return text;

    let end = text.length;
    while (end > 0 && context.measureText(`${text.slice(0, end)}…`).width > maxWidth) end--;

    return `${text.slice(0, end)}…`;
}

export function snapshotText(text: string | null | undefined): string {
    return cleanText(text ?? '');
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('empty snapshot'))), 'image/png');
    });
}
