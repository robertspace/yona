import { useState } from 'react';
import type { FormEvent } from 'react';

import Button from 'dashboard/components-next/button/Button';
import { ApiError } from 'dashboard/helper/apiClient';

import { t } from '../../i18n';
import type { ScreenAction, ScreenPlayback, VenueScreen } from '../types';

interface ScreenPanelProps {
    screens: VenueScreen[];
    playbacks: Record<string, ScreenPlayback>;
    mySeatId: string | null;
    myId: number;
    // Phòng có thoại thì chia sẻ được màn hình làm nguồn chiếu.
    canShare: boolean;
    nameOf: (userId: number) => string;
    onAction: (screenId: string, action: ScreenAction, url?: string) => Promise<void>;
}

const UNPROCESSABLE = 422;

type TargetChoice = 'shared' | 'mine';

// Dòng trạng thái màn: ai đang chiếu gì, để phòng công khai biết ai vừa đổi video.
function playbackLabel(playback: ScreenPlayback | undefined, nameOf: (userId: number) => string): string {
    if (!playback) return t('THEATER.ROOM.SCREEN.NOTHING');
    const name = nameOf(playback.setBy);
    if (playback.source === 'share') return t('THEATER.ROOM.SCREEN.SHARING_BY', { name });
    return t(playback.pausedAt === null ? 'THEATER.ROOM.SCREEN.PLAYING_BY' : 'THEATER.ROOM.SCREEN.PAUSED_BY', { name });
}

// Điều khiển màn chiếu: chọn màn (màn chung, hoặc màn máy mình đang ngồi ở quán net), dán link YouTube.
export default function ScreenPanel({ screens, playbacks, mySeatId, myId, canShare, nameOf, onAction }: ScreenPanelProps) {
    const sharedScreen = screens.find(screen => screen.kind === 'shared') ?? null;
    const myScreen = screens.find(screen => screen.kind === 'personal' && screen.seatId === mySeatId) ?? null;
    const hasPersonalScreens = screens.some(screen => screen.kind === 'personal');

    // Nhớ lựa chọn (màn chung / màn của tôi), không nhớ mã màn: ngồi xuống hay đổi máy khi bảng đang mở
    // thì "màn của tôi" tự trỏ đúng máy đang ngồi.
    const [choice, setChoice] = useState<TargetChoice>(myScreen ? 'mine' : 'shared');
    const [url, setUrl] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const target = choice === 'mine' ? myScreen : sharedScreen;
    const playback = target ? playbacks[target.id] : undefined;
    const targetUnavailable = choice === 'mine' && myScreen === null;

    const run = (action: ScreenAction, link?: string) => {
        if (!target || targetUnavailable) return;
        setBusy(true);
        setError(null);
        onAction(target.id, action, link)
            .then(() => action === 'play' && setUrl(''))
            .catch(reason => {
                if (action === 'share') setError(t('THEATER.ROOM.SCREEN.SHARE_FAILED'));
                else setError(t(reason instanceof ApiError && reason.status === UNPROCESSABLE ? 'THEATER.ROOM.SCREEN.INVALID_URL' : 'THEATER.ROOM.SCREEN.FAILED'));
            })
            .finally(() => setBusy(false));
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (url.trim()) run('play', url.trim());
    };

    const targets = [
        sharedScreen && { choice: 'shared' as const, label: t('THEATER.ROOM.SCREEN.TARGET_SHARED') },
        hasPersonalScreens && { choice: 'mine' as const, label: t('THEATER.ROOM.SCREEN.TARGET_MINE') },
    ].filter(Boolean) as { choice: TargetChoice; label: string }[];

    return (
        <div className="flex w-full flex-col gap-3">
            <h2 className="text-sm font-medium text-n-slate-12">{t('THEATER.ROOM.SCREEN.TITLE')}</h2>

            {targets.length > 1 && (
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-n-alpha-2 p-1">
                    {targets.map(option => (
                        <button
                            key={option.choice}
                            type="button"
                            onClick={() => setChoice(option.choice)}
                            className={`h-9 rounded-md text-sm ${choice === option.choice ? 'bg-n-surface-raised text-n-slate-12 shadow-sm' : 'text-n-slate-11'}`}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            )}

            {targetUnavailable ? (
                <p className="text-sm text-n-slate-11">{t('THEATER.ROOM.SCREEN.MINE_NEEDS_SEAT')}</p>
            ) : (
                <>
                    <form onSubmit={submit} className="flex gap-2">
                        <input
                            value={url}
                            onChange={event => setUrl(event.target.value)}
                            placeholder={t('THEATER.ROOM.SCREEN.URL_PLACEHOLDER')}
                            inputMode="url"
                            className="field-surface h-10 min-w-0 flex-1 rounded-lg px-3 text-sm text-n-slate-12 outline-none"
                        />
                        <Button type="submit" label={t('THEATER.ROOM.SCREEN.PLAY')} isLoading={busy} disabled={!url.trim()} />
                    </form>

                    {canShare && !(playback?.source === 'share' && playback.setBy === myId) && (
                        <Button slate faded icon="i-lucide-screen-share" label={t('THEATER.ROOM.SCREEN.SHARE')} onClick={() => run('share')} disabled={busy} />
                    )}

                    <div className="flex items-center gap-3 rounded-lg bg-n-alpha-2 p-2">
                        {playback?.source === 'youtube' ? (
                            <img src={`https://i.ytimg.com/vi/${playback.videoId}/default.jpg`} alt="" className="h-10 w-16 shrink-0 rounded-md object-cover" />
                        ) : (
                            <span className={`${playback ? 'i-lucide-monitor-up text-n-teal-11' : 'i-lucide-tv text-n-slate-10'} size-5 shrink-0`} aria-hidden />
                        )}
                        <span className="min-w-0 flex-1 truncate text-sm text-n-slate-11">{playbackLabel(playback, nameOf)}</span>
                        {playback && (
                            <div className="flex shrink-0 gap-1">
                                {playback.source === 'youtube' && (
                                    <Button
                                        sm
                                        slate
                                        faded
                                        icon={playback.pausedAt === null ? 'i-lucide-pause' : 'i-lucide-play'}
                                        aria-label={t(playback.pausedAt === null ? 'THEATER.ROOM.SCREEN.PAUSE' : 'THEATER.ROOM.SCREEN.RESUME')}
                                        title={t(playback.pausedAt === null ? 'THEATER.ROOM.SCREEN.PAUSE' : 'THEATER.ROOM.SCREEN.RESUME')}
                                        onClick={() => run(playback.pausedAt === null ? 'pause' : 'resume')}
                                        disabled={busy}
                                    />
                                )}
                                <Button
                                    sm
                                    ruby
                                    faded
                                    icon="i-lucide-power"
                                    aria-label={t(playback.source === 'share' && playback.setBy === myId ? 'THEATER.ROOM.SCREEN.STOP_SHARE' : 'THEATER.ROOM.SCREEN.STOP')}
                                    title={t(playback.source === 'share' && playback.setBy === myId ? 'THEATER.ROOM.SCREEN.STOP_SHARE' : 'THEATER.ROOM.SCREEN.STOP')}
                                    onClick={() => run('stop')}
                                    disabled={busy}
                                />
                            </div>
                        )}
                    </div>
                </>
            )}

            {error && <p className="text-sm text-n-ruby-11">{error}</p>}
        </div>
    );
}
