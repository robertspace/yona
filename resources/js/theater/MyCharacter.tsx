import { useEffect, useRef, useState } from 'react';

import { putJson } from 'dashboard/helper/apiClient';

import { t } from '../i18n';
import { CharacterPreview } from './engine/CharacterPreview';
import { DEFAULT_OUTFIT, OUTFITS } from './engine/outfits';

const OUTFIT_SETTING = 'theater_outfit';

// Nhân vật của mình: xem trước 3D và chọn màu áo; lưu ngay vào hồ sơ, mọi phòng đều thấy màu này.
// Sống trong thanh bên của phòng (RoomSidebar), không còn ở sảnh — vào phòng không phải đi qua bước này trước.
export function MyCharacter({ initialOutfit }: { initialOutfit: string | null }) {
    const previewRef = useRef<HTMLDivElement>(null);
    const previewInstance = useRef<CharacterPreview | null>(null);
    const [outfit, setOutfit] = useState(initialOutfit ?? DEFAULT_OUTFIT);
    const [previewFailed, setPreviewFailed] = useState(false);
    const [saveFailed, setSaveFailed] = useState(false);

    useEffect(() => {
        const container = previewRef.current;
        if (!container) return;
        try {
            const preview = new CharacterPreview(container);
            previewInstance.current = preview;
            preview.load(initialOutfit).catch(() => setPreviewFailed(true));
            return () => preview.dispose();
        } catch {
            setPreviewFailed(true);
        }
        // Khung xem trước dựng một lần; đổi màu đi qua setOutfit.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const choose = (key: string) => {
        setOutfit(key);
        setSaveFailed(false);
        previewInstance.current?.setOutfit(key);
        putJson('/api/v1/profile', { ui_settings: { [OUTFIT_SETTING]: key } }).catch(() => setSaveFailed(true));
    };

    return (
        <section className="flex flex-col items-center gap-4 p-4 sm:flex-row sm:items-center">
            <div ref={previewRef} className="relative h-44 w-36 shrink-0 overflow-hidden rounded-xl bg-n-surface-hover">
                {previewFailed && <span className="i-lucide-user-round absolute inset-0 m-auto size-10 text-n-slate-10" aria-hidden />}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-3 text-center sm:text-start">
                <div>
                    <h2 className="text-base font-medium text-n-slate-12">{t('THEATER.CHARACTER.TITLE')}</h2>
                    <p className="text-sm text-n-slate-11">{t('THEATER.CHARACTER.HINT')}</p>
                </div>
                <div role="radiogroup" aria-label={t('THEATER.CHARACTER.TITLE')} className="grid grid-cols-4 place-items-center gap-3 sm:flex sm:flex-wrap sm:gap-2">
                    {OUTFITS.map(option => (
                        <button
                            key={option.key}
                            type="button"
                            role="radio"
                            aria-checked={outfit === option.key}
                            aria-label={t(`THEATER.CHARACTER.OUTFITS.${option.key.toUpperCase()}`)}
                            title={t(`THEATER.CHARACTER.OUTFITS.${option.key.toUpperCase()}`)}
                            onClick={() => choose(option.key)}
                            className={`size-10 rounded-full outline-offset-2 transition sm:size-9 ${outfit === option.key ? 'outline outline-2 outline-n-brand' : 'hover:scale-110'}`}
                            style={{ backgroundColor: option.swatch }}
                        />
                    ))}
                </div>
                {saveFailed && <p className="text-sm text-n-ruby-11">{t('THEATER.CHARACTER.SAVE_FAILED')}</p>}
            </div>
        </section>
    );
}
