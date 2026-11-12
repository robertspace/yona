import Icon from './Icon';
import { ICONS } from 'dashboard/icons';

// Icon theo đuôi tệp, dùng chung cho tin nhắn, trích dẫn, kho tệp và lịch. Loại tệp có ứng dụng quen thuộc
// (PDF, Word, Excel, PowerPoint, JSON, HTML, JS, Python, Figma) hiện logo màu ở resources/images/file-types,
// nhúng sẵn vào bundle dạng data URL để hiện ngay, không chờ tải từng tệp; loại còn lại là icon nét tô màu riêng.
const BRAND_ICON_SOURCES = import.meta.glob<string>('../../../../images/file-types/*.svg', { eager: true, query: '?inline', import: 'default' });

const brandIconSource = (name: string): string | undefined =>
    Object.entries(BRAND_ICON_SOURCES).find(([path]) => path.endsWith(`/${name}.svg`))?.[1];

const BRAND_ICONS: Record<string, string> = {
    pdf: 'pdf',
    doc: 'microsoft-word',
    docx: 'microsoft-word',
    odt: 'microsoft-word',
    rtf: 'microsoft-word',
    xls: 'microsoft-excel',
    xlsx: 'microsoft-excel',
    ods: 'microsoft-excel',
    csv: 'microsoft-excel',
    ppt: 'microsoft-powerpoint',
    pptx: 'microsoft-powerpoint',
    odp: 'microsoft-powerpoint',
    json: 'json',
    html: 'html5',
    htm: 'html5',
    js: 'javascript',
    mjs: 'javascript',
    py: 'python',
    fig: 'figma',
};

interface TintedIcon {
    icon: string;
    tint: string;
}

const tinted = (icon: string, tint: string): TintedIcon => ({ icon, tint });

const ARCHIVE = tinted(ICONS.fileArchive, '!text-n-amber-10');
const CODE = tinted(ICONS.fileCode, '!text-n-cyan-9');
const IMAGE = tinted(ICONS.fileImage, '!text-n-teal-10');
const AUDIO = tinted(ICONS.fileAudio, '!text-n-pink-9');
const VIDEO = tinted(ICONS.fileVideo, '!text-n-ruby-9');
const TEXT = tinted(ICONS.fileText, '!text-n-blue-9');

const TINTED_ICONS: Record<string, TintedIcon> = {
    '7z': ARCHIVE,
    gz: ARCHIVE,
    rar: ARCHIVE,
    tar: ARCHIVE,
    zip: ARCHIVE,
    xml: CODE,
    ts: CODE,
    css: CODE,
    sql: CODE,
    md: TEXT,
    txt: TEXT,
    pfx: tinted(ICONS.fileCertificate, '!text-n-green-9'),
    png: IMAGE,
    jpg: IMAGE,
    jpeg: IMAGE,
    gif: IMAGE,
    webp: IMAGE,
    heic: IMAGE,
    svg: IMAGE,
    mp3: AUDIO,
    m4a: AUDIO,
    wav: AUDIO,
    ogg: AUDIO,
    aac: AUDIO,
    mp4: VIDEO,
    mov: VIDEO,
    webm: VIDEO,
    mkv: VIDEO,
};

const OTHER = tinted(ICONS.file, '!text-n-slate-11');

interface FileIconProps {
    fileType: string;
    className?: string;
}

export const extensionOf = (filename: string) => (filename.includes('.') ? filename.split('.').pop()!.toLowerCase() : '');

// Icon nằm trên ô trắng bo góc (như icon ứng dụng) để luôn rõ trên mọi nền: bong bóng gửi đi màu xanh,
// chế độ tối, thẻ màu. className của nơi gọi quyết định cỡ ô; icon bên trong chiếm phần lớn ô.
const TILE = '!inline-flex shrink-0 items-center justify-center rounded-[22%] bg-white align-middle shadow-[0_0_0_1px_rgba(0,0,0,0.06)]';
const GLYPH_SIZE = 'size-[78%]';

export default function FileIcon({ fileType, className = '' }: FileIconProps) {
    const extension = fileType.toLowerCase();
    const brand = BRAND_ICONS[extension] ? brandIconSource(BRAND_ICONS[extension]) : undefined;
    const { icon, tint } = TINTED_ICONS[extension] ?? OTHER;

    return (
        <span aria-hidden className={`${className} ${TILE}`}>
            {brand ? (
                <img src={brand} alt="" className={`${GLYPH_SIZE} object-contain`} />
            ) : (
                <Icon icon={icon} className={`${GLYPH_SIZE} shrink-0 ${tint}`} />
            )}
        </span>
    );
}
