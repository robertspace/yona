import { useEffect, useRef, useState } from 'react';

import { useAlert } from 'dashboard/composables/useAlert';
import { parseApiErrorMessage } from 'dashboard/helper/apiClient';
import StickerImageEditor from 'dashboard/settings/customStickers/StickerImageEditor';
import { accountStickerLibraryBase, createStickerLibraryApi } from 'dashboard/settings/customStickers/stickerLibraryApi';
import type { StickerLibraryApi } from 'dashboard/settings/customStickers/stickerLibraryApi';
import { stickerLimitsFromMeta } from 'dashboard/settings/customStickers/stickerLimits';
import { prepareStickerUpload } from 'dashboard/settings/customStickers/stickerUploadFile';
import type { LibrarySticker, StickerLibraryListing, UploadedSticker } from 'dashboard/settings/customStickers/types';

import { t } from '../../../i18n';
import type { StickerItem } from '../stickerApi';

// Ảnh trong một tin (ảnh bạn gửi, hay sticker họ tự làm) thành sticker trong kho của mình
// bằng đúng trình chỉnh của kho sticker. Sticker lưu vào một bộ riêng của kho, bộ đó tự xuất
// bản khi có sticker đầu tiên sẵn sàng để bảng chọn sticker thấy ngay, rồi mời gửi luôn.

const READY_POLL_MS = 1500;
const READY_POLL_ATTEMPTS = 20;
// Mã sticker kho Yona trong bảng chọn: tiền tố + id (YonaStickerCatalog::ID_PREFIX).
const LIBRARY_ID_PREFIX = 'yona:';

interface Loaded {
    file: File;
    listing: StickerLibraryListing;
}

interface SavedSticker {
    packId: number;
    sticker: UploadedSticker;
}

interface MakeStickerFromImageProps {
    accountId: number;
    imageUrl: string;
    onSendSticker: (sticker: StickerItem) => void;
    onClose: () => void;
}

async function loadImageFile(imageUrl: string): Promise<File> {
    const response = await fetch(imageUrl, { credentials: 'include' });
    if (!response.ok) throw new Error(`image ${response.status}`);
    const blob = await response.blob();
    const extension = blob.type.split('/')[1] ?? 'png';

    return new File([blob], `${t('CONVERSATION.MAKE_STICKER.FILE_NAME')}.${extension}`, { type: blob.type });
}

function wait(milliseconds: number): Promise<void> {
    return new Promise(resolve => window.setTimeout(resolve, milliseconds));
}

// Bộ dành cho sticker lấy từ tin nhắn, còn chỗ thì dùng tiếp, hết chỗ hay chưa có thì tạo mới.
async function packWithRoom(api: StickerLibraryApi, listing: StickerLibraryListing): Promise<number> {
    const packName = t('CONVERSATION.MAKE_STICKER.PACK_NAME');
    const maxStickers = stickerLimitsFromMeta(listing.meta).maxStickers;
    const existing = listing.payload.find(pack => pack.name === packName && (pack.stickers_count ?? 0) < maxStickers);

    return existing?.id ?? (await api.createPack(packName)).id;
}

// Sticker dựng ở worker: chờ tới khi xong, hỏng, hoặc quá lâu (vẫn đang dựng).
async function waitUntilReady(api: StickerLibraryApi, saved: SavedSticker): Promise<LibrarySticker | 'failed' | 'pending'> {
    if (saved.sticker.status === 'ready') return saved.sticker;

    for (let attempt = 0; attempt < READY_POLL_ATTEMPTS; attempt += 1) {
        await wait(READY_POLL_MS);
        const sticker = (await api.getPack(saved.packId)).stickers.find(item => item.id === saved.sticker.id);
        if (sticker?.status === 'ready') return sticker;
        if (!sticker || sticker.status === 'failed') return 'failed';
    }

    return 'pending';
}

export default function MakeStickerFromImage({ accountId, imageUrl, onSendSticker, onClose }: MakeStickerFromImageProps) {
    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const apiRef = useRef<StickerLibraryApi>(createStickerLibraryApi(accountStickerLibraryBase(accountId)));
    const savedRef = useRef<SavedSticker | null>(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        let cancelled = false;
        Promise.all([loadImageFile(imageUrl), apiRef.current.listPacks()])
            .then(([file, listing]) => {
                if (!cancelled) setLoaded({ file, listing });
            })
            .catch(() => {
                if (cancelled) return;
                useAlert(t('CONVERSATION.MAKE_STICKER.LOAD_FAILED'));
                onCloseRef.current();
            });

        return () => {
            cancelled = true;
        };
    }, [imageUrl]);

    const announce = async (saved: SavedSticker) => {
        const api = apiRef.current;
        try {
            const sticker = await waitUntilReady(api, saved);
            if (sticker === 'pending' || sticker === 'failed' || !sticker.image_url) {
                useAlert(t(sticker === 'failed' ? 'CONVERSATION.MAKE_STICKER.FAILED' : 'CONVERSATION.MAKE_STICKER.PROCESSING'));
                return;
            }
            // Ảnh đã có trong kho thì máy chủ trả sticker cũ, không thêm vào bộ này.
            if (!saved.sticker.existing && !(await api.getPack(saved.packId)).published) await api.setPublished(saved.packId, true);

            const item: StickerItem = {
                id: `${LIBRARY_ID_PREFIX}${sticker.id}`,
                image_url: sticker.image_url,
                pack_id: `${LIBRARY_ID_PREFIX}${saved.packId}`,
                label: sticker.label,
            };
            useAlert(t('CONVERSATION.MAKE_STICKER.SAVED'), { message: t('CONVERSATION.MAKE_STICKER.SEND_NOW'), onClick: () => onSendSticker(item) });
        } catch (error) {
            useAlert(parseApiErrorMessage(error) ?? t('CONVERSATION.MAKE_STICKER.FAILED'));
        }
    };

    if (!loaded) return null;

    const { listing } = loaded;

    return (
        <StickerImageEditor
            files={[loaded.file]}
            rejected={[]}
            imageSize={listing.meta.image_size}
            limits={stickerLimitsFromMeta(listing.meta)}
            onUpload={async (file, upload, options) => {
                const packId = await packWithRoom(apiRef.current, listing);
                const sticker = await apiRef.current.uploadSticker(packId, await prepareStickerUpload(file, listing.meta.max_upload_kb * 1024), upload, options);
                savedRef.current = { packId, sticker };

                return sticker;
            }}
            onUpdateExisting={(stickerId, changes) => {
                const packId = savedRef.current?.packId;

                return packId === undefined ? Promise.resolve() : apiRef.current.updateSticker(packId, stickerId, changes);
            }}
            onClose={() => {
                if (savedRef.current) void announce(savedRef.current);
                onClose();
            }}
        />
    );
}
