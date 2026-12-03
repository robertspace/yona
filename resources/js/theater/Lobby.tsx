import { useEffect, useState } from 'react';
import { router, usePage } from '@inertiajs/react';

import Dashboard from 'dashboard/Dashboard';
import Button from 'dashboard/components-next/button/Button';
import { accountScopedUrl } from 'dashboard/helper/URLHelper';
import type { DashboardPageProps } from 'dashboard/types';

import { t } from '../i18n';
import { fetchVenueSummaries, openPrivateRoom } from './api';
import { theaterDock } from './dock/theaterDockStore';
import type { TheaterPerson, VenueSummary } from './types';
import { venueDescription, venueName } from './venueText';

interface LobbyPageProps extends DashboardPageProps {
    venues: VenueSummary[];
    me: TheaterPerson;
}

const REFRESH_MS = 15000;

const previewUrl = (venueKey: string) => `/theater/previews/${venueKey}.webp`;

// Sảnh Yona Theater: chọn một không gian để vào phòng công khai hoặc mở phòng riêng mời bạn bè.
export default function TheaterLobby() {
    const { venues: initialVenues, currentAccount } = usePage<LobbyPageProps>().props;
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
