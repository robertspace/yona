import { styledQrPng } from 'shared/qr/StyledQr';

// Ảnh thẻ kết bạn để tải về, in hay gửi đi: mã QR lớn, tên, @username và lời nhắn quét mã.
// Vẽ ở 2x để in và xem trên màn hình nét vẫn rõ.
const PIXEL_RATIO = 2;
const CARD_WIDTH = 360;
const CARD_PADDING = 28;
const QR_SIZE = CARD_WIDTH - CARD_PADDING * 2;
const NAME_SIZE = 22;
const USERNAME_SIZE = 15;
const HINT_SIZE = 13;
const LINK_SIZE = 12;
const BRAND_BLUE = '#1572E8';

interface FriendQrCardInput {
    url: string;
    name: string;
    username: string;
    hint: string;
}

export function friendLinkUrl(username: string): string {
    return `${window.location.origin}/@${username}`;
}

export function friendQrFileName(username: string): string {
    return `yona-${username}-qr.png`;
}

function fontFamily(): string {
    return getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
}

function ellipsize(context: CanvasRenderingContext2D, text: string, maxWidth: number): string {
    if (context.measureText(text).width <= maxWidth) return text;

    let cut = text.length;
    while (cut > 1 && context.measureText(`${text.slice(0, cut)}…`).width > maxWidth) cut--;

    return `${text.slice(0, cut)}…`;
}

async function blobImage(blob: Blob): Promise<HTMLImageElement> {
    const objectUrl = URL.createObjectURL(blob);
    try {
        const image = new Image();
        image.src = objectUrl;
        await image.decode();

        return image;
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}

export async function renderFriendQrCard({ url, name, username, hint }: FriendQrCardInput): Promise<Blob> {
    const qr = await blobImage(await styledQrPng(url, QR_SIZE * PIXEL_RATIO));
    const family = fontFamily();
    const textWidth = CARD_WIDTH - CARD_PADDING * 2;
    const nameTop = CARD_PADDING + QR_SIZE + 22;
    const usernameTop = nameTop + NAME_SIZE + 8;
    const hintTop = usernameTop + USERNAME_SIZE + 18;
    const linkTop = hintTop + HINT_SIZE + 8;
    const height = linkTop + LINK_SIZE + CARD_PADDING;

    const canvas = document.createElement('canvas');
    canvas.width = CARD_WIDTH * PIXEL_RATIO;
    canvas.height = height * PIXEL_RATIO;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');

    context.scale(PIXEL_RATIO, PIXEL_RATIO);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, CARD_WIDTH, height);
    context.drawImage(qr, CARD_PADDING, CARD_PADDING, QR_SIZE, QR_SIZE);

    context.textAlign = 'center';
    context.textBaseline = 'top';
    const centerX = CARD_WIDTH / 2;

    context.fillStyle = '#111827';
    context.font = `600 ${NAME_SIZE}px ${family}`;
    context.fillText(ellipsize(context, name, textWidth), centerX, nameTop);

    context.fillStyle = '#4b5563';
    context.font = `400 ${USERNAME_SIZE}px ${family}`;
    context.fillText(ellipsize(context, `@${username}`, textWidth), centerX, usernameTop);

    context.fillStyle = BRAND_BLUE;
    context.font = `600 ${HINT_SIZE}px ${family}`;
    context.fillText(ellipsize(context, hint, textWidth), centerX, hintTop);

    context.fillStyle = '#6b7280';
    context.font = `400 ${LINK_SIZE}px ${family}`;
    context.fillText(ellipsize(context, url.replace(/^https?:\/\//, ''), textWidth), centerX, linkTop);

    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('PNG unavailable'))), 'image/png');
    });
}
