import { useEffect, useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';

import Dashboard from 'dashboard/Dashboard';
import Button from 'dashboard/components-next/button/Button';
import { putJson } from 'dashboard/helper/apiClient';
import { accountScopedUrl } from 'dashboard/helper/URLHelper';
import type { DashboardPageProps } from 'dashboard/types';

import { t } from '../i18n';
import { fetchVenueSummaries, openPrivateRoom } from './api';
import { theaterDock } from './dock/theaterDockStore';
import { CharacterPreview } from './engine/CharacterPreview';
import { DEFAULT_OUTFIT, OUTFITS } from './engine/outfits';
import type { TheaterPerson, VenueSummary } from './types';
import { venueDescription, venueName } from './venueText';

interface LobbyPageProps extends DashboardPageProps {
    venues: VenueSummary[];
    me: TheaterPerson;
}

const OUTFIT_SETTING = 'theater_outfit';

// Nhân vật của mình: xem trước 3D và chọn màu áo; lưu ngay vào hồ sơ, mọi phòng đều thấy màu này.
function MyCharacter({ initialOutfit }: { initialOutfit: string | null }) {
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
        <section className="flex flex-col items-center gap-4 rounded-xl bg-n-surface-panel p-4 shadow-sm outline outline-1 outline-n-weak sm:flex-row sm:items-center">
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

const REFRESH_MS = 15000;

const previewUrl = (venueKey: string) => `/theater/previews/${venueKey}.webp`;

// Sảnh Yona Theater: chọn một không gian để vào phòng công khai hoặc mở phòng riêng mời bạn bè.
export default function TheaterLobby() {
    const { venues: initialVenues, currentAccount, me } = usePage<LobbyPageProps>().props;
    const [venues, setVenues] = useState(initialVenues);
    const [openingKey, setOpeningKey] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [ejected, setEjected] = useState(() => theaterDock.takeEjected());

    useEffect(() => {
        const timer = window.setInterval(() => {
            fetchVenueSummaries().then(setVenues).catch(() => undefined);
        }, REFRESH_MS);
        return () => window.clearInterval(timer);
    }, []);

    const roomUrl = (venueKey: string, code?: string) => accountScopedUrl(currentAccount.id, code ? `theater/${venueKey}/${code}` : `theater/${venueKey}`);

    const openPrivate = (venueKey: string) => {
        setOpeningKey(venueKey);
        setError(null);
        openPrivateRoom(venueKey)
            .then(({ code }) => router.visit(roomUrl(venueKey, code)))
            .catch(() => {
                setError(t('THEATER.OPEN_PRIVATE_FAILED'));
                setOpeningKey(null);
            });
    };

    return (
        <Dashboard>
            <div className="h-full overflow-y-auto bg-n-surface-canvas">
                <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
                    <header className="flex flex-col gap-1">
                        <h1 className="text-xl font-medium text-n-slate-12">{t('THEATER.TITLE')}</h1>
                        <p className="text-sm text-n-slate-11">{t('THEATER.SUBTITLE')}</p>
                    </header>

                    {ejected && (
                        <div role="status" className="flex items-center gap-3 rounded-xl bg-n-amber-3 px-4 py-3 text-sm text-n-amber-12 outline outline-1 outline-n-amber-6">
                            <span className="i-lucide-rocket size-5 shrink-0" aria-hidden />
                            <p className="mb-0 min-w-0 flex-1">{t('THEATER.EJECTED')}</p>
                            <button type="button" aria-label={t('THEATER.DISMISS')} title={t('THEATER.DISMISS')} onClick={() => setEjected(false)} className="grid size-8 shrink-0 place-content-center rounded-md hover:bg-n-alpha-2">
                                <span className="i-lucide-x size-4" aria-hidden />
                            </button>
                        </div>
                    )}

                    <MyCharacter initialOutfit={me.outfit} />

                    {error && <p className="text-sm text-n-ruby-11">{error}</p>}

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {venues.map(venue => (
                            <article key={venue.key} className="flex flex-col overflow-hidden rounded-xl bg-n-surface-panel shadow-sm outline outline-1 outline-n-weak">
                                <button type="button" onClick={() => router.visit(roomUrl(venue.key))} className="relative block aspect-video w-full bg-n-surface-hover p-0">
                                    <img src={previewUrl(venue.key)} alt="" className="size-full object-cover" />
                                    <span className="absolute start-2 top-2 flex items-center gap-1.5 rounded-full bg-[rgba(0,0,0,0.6)] px-2 py-0.5 text-xs text-white">
                                        <span className={`size-1.5 rounded-full ${venue.occupancy > 0 ? 'bg-n-teal-9' : 'bg-white/50'}`} />
                                        {venue.occupancy > 0 ? t('THEATER.PEOPLE_HERE', { count: venue.occupancy }) : t('THEATER.NOBODY_HERE')}
                                    </span>
                                </button>
                                <div className="flex flex-1 flex-col gap-1 p-4">
                                    <h2 className="text-base font-medium text-n-slate-12">{venueName(venue.key)}</h2>
                                    <p className="flex-1 text-sm text-n-slate-11">{venueDescription(venue.key)}</p>
                                    <div className="mt-3 flex gap-2">
                                        <Button className="flex-1" label={t('THEATER.ENTER')} icon="i-lucide-log-in" onClick={() => router.visit(roomUrl(venue.key))} />
                                        <Button
                                            slate
                                            faded
                                            label={t('THEATER.OPEN_PRIVATE')}
                                            icon="i-lucide-lock"
                                            isLoading={openingKey === venue.key}
                                            onClick={() => openPrivate(venue.key)}
                                        />
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                </div>
            </div>
        </Dashboard>
    );
}
