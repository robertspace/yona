import FileIcon from './FileIcon';
import Icon from './Icon';
import { ICONS } from 'dashboard/icons';

// Icon đứng trước dòng xem trước tin có đính kèm (danh sách hội thoại, kết quả tìm kiếm).
// Tệp thường dùng đúng icon màu theo đuôi tệp như bong bóng chat; ảnh, âm thanh, video, vị trí, liên kết giữ icon loại.
const KIND_ICONS: Record<string, string> = {
    image: ICONS.attachmentImage,
    audio: ICONS.attachmentAudio,
    video: ICONS.attachmentVideo,
    file: ICONS.attachmentFile,
    location: ICONS.attachmentLocation,
    fallback: ICONS.attachmentLink,
};

export default function AttachmentKindIcon({ fileType, extension, className }: { fileType: string; extension?: string | null; className: string }) {
    if (fileType === 'file' && extension) return <FileIcon fileType={extension} className={className} />;
    const icon = KIND_ICONS[fileType];

    return icon ? <Icon icon={icon} className={className} /> : null;
}
