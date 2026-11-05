import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import Button from 'dashboard/components-next/button/Button';
import { ApiError } from 'dashboard/helper/apiClient';

import { t } from '../../i18n';
import type { ScreenCommand } from '../api';
import { CAPTION_FONT_SIZES, captionPreference, onCaptionPreferenceChange, setCaptionPreference } from '../engine/captions';
import type { CaptionTrack } from '../engine/captions';
import { PlaylistUnavailableError } from '../useTheaterSession';
import type { QueuedVideo, ScreenAction, ScreenPlayback, ScreenProgress, VenueScreen } from '../types';

interface ScreenPanelProps {
    screens: VenueScreen[];
    playbacks: Record<string, ScreenPlayback>;
    mySeatId: string | null;
    myId: number;
    // Phòng có thoại thì chia sẻ được màn hình làm nguồn chiếu.
    canShare: boolean;
    nameOf: (userId: number) => string;
    progressOf: (screenId: string) => ScreenProgress | null;
    onAction: (screenId: string, action: ScreenAction, command?: ScreenCommand) => Promise<void>;
}

const UNPROCESSABLE = 422;
const PROGRESS_REFRESH_MS = 500;
const SKIP_SECONDS = 10;

type TargetChoice = 'shared' | 'mine';

const thumbnailOf = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/default.jpg`;
const titleOf = (video: { title: string | null }) => video.title ?? t('THEATER.ROOM.SCREEN.UNTITLED');

function formatTime(totalSeconds: number): string {
    const seconds = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = String(seconds % 60).padStart(2, '0');
    return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

// Dòng trạng thái màn: ai đang chiếu gì, để phòng công khai biết ai vừa đổi video.
function playbackLabel(playback: ScreenPlayback | undefined, ended: boolean, nameOf: (userId: number) => string): string {
    if (!playback) return t('THEATER.ROOM.SCREEN.NOTHING');
    const name = nameOf(playback.setBy);
    if (playback.source === 'share') return t('THEATER.ROOM.SCREEN.SHARING_BY', { name });
    if (ended) return t('THEATER.ROOM.SCREEN.ENDED');
    return t(playback.pausedAt === null ? 'THEATER.ROOM.SCREEN.PLAYING_BY' : 'THEATER.ROOM.SCREEN.PAUSED_BY', { name });
}

function errorText(action: ScreenAction, reason: unknown): string {
    if (action === 'share') return t('THEATER.ROOM.SCREEN.SHARE_FAILED');
    if (reason instanceof PlaylistUnavailableError) return t('THEATER.ROOM.SCREEN.PLAYLIST_FAILED');
    return t(reason instanceof ApiError && reason.status === UNPROCESSABLE ? 'THEATER.ROOM.SCREEN.INVALID_URL' : 'THEATER.ROOM.SCREEN.FAILED');
}

// Điều khiển màn chiếu như trình phát YouTube: dán link video/playlist để chiếu ngay hoặc xếp hàng chờ,
// tua, tạm dừng, chuyển video; cả phòng thấy cùng một trạng thái.
export default function ScreenPanel({ screens, playbacks, mySeatId, myId, canShare, nameOf, progressOf, onAction }: ScreenPanelProps) {
    const sharedScreen = screens.find(screen => screen.kind === 'shared') ?? null;
    const myScreen = screens.find(screen => screen.kind === 'personal' && screen.seatId === mySeatId) ?? null;
    const hasPersonalScreens = screens.some(screen => screen.kind === 'personal');

    // Nhớ lựa chọn (màn chung / màn của tôi), không nhớ mã màn: ngồi xuống hay đổi máy khi bảng đang mở
    // thì "màn của tôi" tự trỏ đúng máy đang ngồi.
    const [choice, setChoice] = useState<TargetChoice>(myScreen ? 'mine' : 'shared');
    const [url, setUrl] = useState('');
    const [busyAction, setBusyAction] = useState<ScreenAction | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [progress, setProgress] = useState<ScreenProgress | null>(null);
    const [scrubbing, setScrubbing] = useState<number | null>(null);

    const target = choice === 'mine' ? myScreen : sharedScreen;
    const playback = target ? playbacks[target.id] : undefined;
    const targetUnavailable = choice === 'mine' && myScreen === null;
    const isVideo = playback?.source === 'youtube';
    const ended = progress?.ended ?? false;
    const busy = busyAction !== null;

    useEffect(() => {
        if (!target || !isVideo) {
            setProgress(null);
            return;
        }
        const refresh = () => setProgress(progressOf(target.id));
        refresh();
        const timer = window.setInterval(refresh, PROGRESS_REFRESH_MS);
        return () => window.clearInterval(timer);
    }, [target, isVideo, playback, progressOf]);

    const run = (action: ScreenAction, command?: ScreenCommand) => {
        if (!target || targetUnavailable) return;
        setBusyAction(action);
        setError(null);
        onAction(target.id, action, command)
            .then(() => (action === 'play' || action === 'queue') && setUrl(''))
            .catch(reason => setError(errorText(action, reason)))
            .finally(() => setBusyAction(null));
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (url.trim()) run('play', { url: url.trim() });
    };

    const seekTo = (seconds: number) => {
        const duration = progress?.duration ?? Infinity;
        run('seek', { seconds: Math.max(0, Math.min(seconds, duration - 1)) });
    };

    const commitScrub = () => {
        if (scrubbing === null) return;
        seekTo(scrubbing);
        setScrubbing(null);
    };

    const targets = [
        sharedScreen && { choice: 'shared' as const, label: t('THEATER.ROOM.SCREEN.TARGET_SHARED') },
        hasPersonalScreens && { choice: 'mine' as const, label: t('THEATER.ROOM.SCREEN.TARGET_MINE') },
    ].filter(Boolean) as { choice: TargetChoice; label: string }[];

    const position = scrubbing ?? progress?.current ?? 0;
    const duration = progress?.duration ?? null;
    const isPaused = playback?.pausedAt !== null || ended;
    const queue: QueuedVideo[] = playback?.queue ?? [];
    const iconButton = (icon: string, label: string, onClick: () => void, disabled = false) => (
        <Button sm slate faded icon={icon} aria-label={label} title={label} onClick={onClick} disabled={busy || disabled} />
    );

    return (
        <div className="flex max-h-[calc(100dvh-15rem)] w-full md:max-h-[calc(100dvh-11rem)] flex-col gap-3 overflow-y-auto">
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
                    <form onSubmit={submit} className="flex flex-col gap-2">
                        <input
                            value={url}
                            onChange={event => setUrl(event.target.value)}
                            placeholder={t('THEATER.ROOM.SCREEN.URL_PLACEHOLDER')}
                            inputMode="url"
                            className="field-surface h-10 min-w-0 rounded-lg px-3 text-sm text-n-slate-12 outline-none"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <Button type="submit" icon="i-lucide-play" label={t('THEATER.ROOM.SCREEN.PLAY')} isLoading={busyAction === 'play'} disabled={!url.trim() || busy} />
                            <Button
                                type="button"
                                slate
                                faded
                                icon="i-lucide-list-plus"
                                label={t('THEATER.ROOM.SCREEN.QUEUE')}
                                isLoading={busyAction === 'queue'}
                                disabled={!url.trim() || busy}
                                onClick={() => run('queue', { url: url.trim() })}
                            />
                        </div>
                    </form>

                    {canShare && !(playback?.source === 'share' && playback.setBy === myId) && (
                        <Button slate faded icon="i-lucide-screen-share" label={t('THEATER.ROOM.SCREEN.SHARE')} onClick={() => run('share')} disabled={busy} />
                    )}

                    <div className="flex flex-col gap-2 rounded-lg bg-n-alpha-2 p-2">
                        <div className="flex items-center gap-3">
                            {isVideo && playback.videoId ? (
                                <img src={thumbnailOf(playback.videoId)} alt="" className="h-10 w-16 shrink-0 rounded-md object-cover" />
                            ) : (
                                <span className={`${playback ? 'i-lucide-monitor-up text-n-teal-11' : 'i-lucide-tv text-n-slate-10'} size-5 shrink-0`} aria-hidden />
                            )}
                            <div className="min-w-0 flex-1">
                                {isVideo && <p className="truncate text-sm font-medium text-n-slate-12">{titleOf(playback)}</p>}
                                <p className="truncate text-xs text-n-slate-11">{playbackLabel(playback, ended, nameOf)}</p>
                            </div>
                        </div>

                        {isVideo && (
                            <div className="flex flex-col gap-1">
                                <input
                                    type="range"
                                    min={0}
                                    max={duration ?? Math.max(position, 1)}
                                    step={1}
                                    value={Math.min(position, duration ?? position)}
                                    disabled={duration === null || busy}
                                    aria-label={t('THEATER.ROOM.SCREEN.SEEK')}
                                    onChange={event => setScrubbing(Number(event.target.value))}
                                    onPointerUp={commitScrub}
                                    onKeyUp={commitScrub}
                                    className="h-5 w-full cursor-pointer accent-n-brand disabled:cursor-default"
                                />
                                <div className="flex justify-between text-xs tabular-nums text-n-slate-11">
                                    <span>{formatTime(position)}</span>
                                    <span>{duration === null ? '--:--' : formatTime(duration)}</span>
                                </div>
                            </div>
                        )}

                        {playback && (
                            <div className="flex items-center justify-center gap-1">
                                {isVideo && (
                                    <>
                                        {iconButton('i-lucide-rotate-ccw', t('THEATER.ROOM.SCREEN.BACK_10'), () => seekTo(position - SKIP_SECONDS), duration === null)}
                                        {iconButton(
                                            isPaused ? 'i-lucide-play' : 'i-lucide-pause',
                                            t(isPaused ? (ended ? 'THEATER.ROOM.SCREEN.REPLAY' : 'THEATER.ROOM.SCREEN.RESUME') : 'THEATER.ROOM.SCREEN.PAUSE'),
                                            () => (ended ? run('seek', { seconds: 0 }) : run(isPaused ? 'resume' : 'pause')),
                                        )}
                                        {iconButton('i-lucide-rotate-cw', t('THEATER.ROOM.SCREEN.FORWARD_10'), () => seekTo(position + SKIP_SECONDS), duration === null || ended)}
                                    </>
                                )}
                                {iconButton('i-lucide-skip-forward', t('THEATER.ROOM.SCREEN.NEXT'), () => run('next'), queue.length === 0)}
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

                    {isVideo && <CaptionControls tracks={progress?.captionTracks ?? []} />}

                    {playback && (
                        <div className="flex flex-col gap-1">
                            <div className="flex min-h-7 items-center justify-between gap-2">
                                <p className="text-xs font-medium text-n-slate-11">{t('THEATER.ROOM.SCREEN.UP_NEXT', { count: queue.length })}</p>
                                {queue.length > 0 && (
                                    <Button xs slate link icon="i-lucide-list-x" label={t('THEATER.ROOM.SCREEN.CLEAR_QUEUE')} isLoading={busyAction === 'clear'} disabled={busy} onClick={() => run('clear')} />
                                )}
                            </div>
                            {queue.length === 0 ? (
                                <p className="text-xs text-n-slate-10">{t('THEATER.ROOM.SCREEN.QUEUE_EMPTY')}</p>
                            ) : (
                                <ol className="flex flex-col gap-1">
                                    {queue.map((video, index) => (
                                        <li key={`${index}-${video.videoId}`} className="flex items-center gap-2 rounded-lg p-1 hover:bg-n-alpha-2">
                                            <span className="w-5 shrink-0 text-center text-xs tabular-nums text-n-slate-10">{index + 1}</span>
                                            <img src={thumbnailOf(video.videoId)} alt="" className="h-8 w-12 shrink-0 rounded object-cover" />
                                            <span className="min-w-0 flex-1 truncate text-sm text-n-slate-12">{titleOf(video)}</span>
                                            {iconButton('i-lucide-play', t('THEATER.ROOM.SCREEN.PLAY_NOW'), () => run('jump', { index }))}
                                            {iconButton('i-lucide-x', t('THEATER.ROOM.SCREEN.REMOVE'), () => run('remove', { index }))}
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </div>
                    )}
                </>
            )}

            {error && <p className="text-sm text-n-ruby-11">{error}</p>}
        </div>
    );
}

const CAPTION_SIZE_LABELS: Record<number, string> = { [-1]: 'SMALL', 0: 'MEDIUM', 1: 'LARGE', 2: 'HUGE' };
const CAPTIONS_OFF = '';

// Phụ đề riêng của người xem: chọn ngôn ngữ video có sẵn (kể cả phụ đề tự tạo) và cỡ chữ.
function CaptionControls({ tracks }: { tracks: CaptionTrack[] }) {
    const [preference, setPreference] = useState(captionPreference);
    useEffect(() => onCaptionPreferenceChange(setPreference), []);
    const update = (next: Partial<typeof preference>) => setCaptionPreference({ ...preference, ...next });

    return (
        <div className="flex flex-col gap-2 rounded-lg bg-n-alpha-2 p-2">
            <label className="flex items-center gap-2 text-sm text-n-slate-12">
                <span className="i-lucide-captions size-4 shrink-0 text-n-slate-11" aria-hidden />
                <span className="shrink-0">{t('THEATER.ROOM.SCREEN.CAPTIONS')}</span>
                <select
                    value={preference.languageCode ?? CAPTIONS_OFF}
                    onChange={event => update({ languageCode: event.target.value || null })}
                    disabled={tracks.length === 0}
                    className="field-surface h-9 min-w-0 flex-1 rounded-lg px-2 text-sm text-n-slate-12 outline-none disabled:opacity-60"
                >
                    <option value={CAPTIONS_OFF}>{t(tracks.length === 0 ? 'THEATER.ROOM.SCREEN.CAPTIONS_NONE' : 'THEATER.ROOM.SCREEN.CAPTIONS_OFF')}</option>
                    {tracks.map(track => (
                        <option key={track.languageCode} value={track.languageCode}>
                            {track.displayName}
                        </option>
                    ))}
                </select>
            </label>
            {preference.languageCode && tracks.length > 0 && (
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-n-alpha-2 p-1" role="radiogroup" aria-label={t('THEATER.ROOM.SCREEN.CAPTION_SIZE')}>
                    {CAPTION_FONT_SIZES.map(size => (
                        <button
                            key={size}
                            type="button"
                            role="radio"
                            aria-checked={preference.fontSize === size}
                            onClick={() => update({ fontSize: size })}
                            className={`h-8 rounded-md text-xs ${preference.fontSize === size ? 'bg-n-surface-raised text-n-slate-12 shadow-sm' : 'text-n-slate-11'}`}
                        >
                            {t(`THEATER.ROOM.SCREEN.CAPTION_SIZES.${CAPTION_SIZE_LABELS[size]}`)}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
