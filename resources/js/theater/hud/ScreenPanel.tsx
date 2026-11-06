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

const thumbnailOf = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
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

// Điều khiển màn chiếu như trình phát YouTube: dán link video/playlist là vào hàng chờ (màn trống thì chiếu
// luôn), tua, tạm dừng, chuyển video, chọn nhiều video trong hàng chờ để ưu tiên hoặc bỏ; cả phòng thấy chung.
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
    const live = progress?.live ?? false;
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

    const run = (action: ScreenAction, command?: ScreenCommand): Promise<boolean> => {
        if (!target || targetUnavailable) return Promise.resolve(false);
        setBusyAction(action);
        setError(null);
        return onAction(target.id, action, command)
            .then(() => true)
            .catch(reason => {
                setError(errorText(action, reason));
                return false;
            })
            .finally(() => setBusyAction(null));
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (!url.trim()) return;
        const field = event.currentTarget.querySelector('input');
        void run('queue', { url: url.trim() }).then(done => {
            if (!done) return;
            setUrl('');
            // Thêm xong trả phím về cảnh để đi tiếp bằng WASD.
            field?.blur();
        });
    };

    const seekTo = (seconds: number) => {
        const duration = progress?.duration ?? Infinity;
        void run('seek', { seconds: Math.max(0, Math.min(seconds, duration - 1)) });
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
    const sharingMine = playback?.source === 'share' && playback.setBy === myId;
    const stopLabel = t(sharingMine ? 'THEATER.ROOM.SCREEN.STOP_SHARE' : 'THEATER.ROOM.SCREEN.STOP');
    const controlButton = (icon: string, label: string, onClick: () => void, disabled = false) => (
        <Button sm slate ghost icon={icon} aria-label={label} title={label} onClick={onClick} disabled={busy || disabled} />
    );

    return (
        <div className="flex flex-col gap-4">
            {targets.length > 1 && (
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-n-alpha-2 p-1">
                    {targets.map(option => (
                        <button
                            key={option.choice}
                            type="button"
                            onClick={() => setChoice(option.choice)}
                            className={`h-8 rounded-md text-sm ${choice === option.choice ? 'bg-n-surface-raised text-n-slate-12 shadow-sm' : 'text-n-slate-11'}`}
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
                    <section className="flex flex-col gap-2">
                        <div className="flex items-center gap-3">
                            {isVideo && playback.videoId ? (
                                <img src={thumbnailOf(playback.videoId)} alt="" className="aspect-video w-24 shrink-0 rounded-md object-cover" />
                            ) : (
                                <span className="flex aspect-video w-24 shrink-0 items-center justify-center rounded-md bg-n-alpha-2">
                                    <span className={`${playback ? 'i-lucide-monitor-up text-n-teal-11' : 'i-lucide-tv text-n-slate-10'} size-5`} aria-hidden />
                                </span>
                            )}
                            <div className="min-w-0 flex-1">
                                {isVideo && <p className="line-clamp-2 text-sm font-medium text-n-slate-12">{titleOf(playback)}</p>}
                                <p className="truncate text-xs text-n-slate-11">{playbackLabel(playback, ended, nameOf)}</p>
                            </div>
                        </div>

                        {isVideo && live && (
                            <p className="flex items-center gap-1.5 text-xs font-medium text-n-ruby-11">
                                <span className="size-2 rounded-full bg-n-ruby-9" aria-hidden />
                                {t('THEATER.ROOM.SCREEN.LIVE')}
                            </p>
                        )}

                        {isVideo && !live && (
                            <div className="flex flex-col">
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
                                    className="h-5 w-full cursor-pointer accent-n-ruby-9 disabled:cursor-default"
                                />
                                <div className="flex justify-between text-xs tabular-nums text-n-slate-11">
                                    <span>{formatTime(position)}</span>
                                    <span>{duration === null ? '--:--' : formatTime(duration)}</span>
                                </div>
                            </div>
                        )}

                        {playback && (
                            <div className="flex items-center gap-1">
                                {isVideo && (
                                    <>
                                        {controlButton('i-lucide-rotate-ccw', t('THEATER.ROOM.SCREEN.BACK_10'), () => seekTo(position - SKIP_SECONDS), duration === null || live)}
                                        {controlButton(
                                            isPaused ? 'i-lucide-play' : 'i-lucide-pause',
                                            t(isPaused ? (ended ? 'THEATER.ROOM.SCREEN.REPLAY' : 'THEATER.ROOM.SCREEN.RESUME') : 'THEATER.ROOM.SCREEN.PAUSE'),
                                            () => void (ended ? run('seek', { seconds: 0 }) : run(isPaused ? 'resume' : 'pause')),
                                        )}
                                        {controlButton('i-lucide-rotate-cw', t('THEATER.ROOM.SCREEN.FORWARD_10'), () => seekTo(position + SKIP_SECONDS), duration === null || ended || live)}
                                    </>
                                )}
                                {controlButton('i-lucide-skip-forward', t('THEATER.ROOM.SCREEN.NEXT'), () => void run('next'), queue.length === 0)}
                                <span className="flex-1" />
                                <Button sm ruby ghost icon="i-lucide-power" aria-label={stopLabel} title={stopLabel} onClick={() => void run('stop')} disabled={busy} />
                            </div>
                        )}

                        {isVideo && <CaptionControls tracks={progress?.captionTracks ?? []} />}
                    </section>

                    <form onSubmit={submit} className="flex items-center gap-2">
                        <div className="field-surface flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg ps-3 pe-1">
                            <span className="i-lucide-link size-4 shrink-0 text-n-slate-10" aria-hidden />
                            <input
                                value={url}
                                onChange={event => setUrl(event.target.value)}
                                onKeyDown={event => event.key === 'Escape' && event.currentTarget.blur()}
                                placeholder={t('THEATER.ROOM.SCREEN.URL_PLACEHOLDER')}
                                aria-label={t('THEATER.ROOM.SCREEN.URL_PLACEHOLDER')}
                                inputMode="url"
                                className="h-full min-w-0 flex-1 bg-transparent text-sm text-n-slate-12 outline-none placeholder:text-n-slate-10"
                            />
                            <Button
                                type="submit"
                                sm
                                icon="i-lucide-list-plus"
                                aria-label={t('THEATER.ROOM.SCREEN.QUEUE')}
                                title={t('THEATER.ROOM.SCREEN.QUEUE')}
                                isLoading={busyAction === 'queue'}
                                disabled={!url.trim() || busy}
                            />
                        </div>
                        {canShare && !sharingMine && (
                            <Button
                                slate
                                faded
                                icon="i-lucide-screen-share"
                                className="size-10 shrink-0"
                                aria-label={t('THEATER.ROOM.SCREEN.SHARE')}
                                title={t('THEATER.ROOM.SCREEN.SHARE')}
                                onClick={() => void run('share')}
                                disabled={busy}
                            />
                        )}
                    </form>

                    {error && <p className="text-sm text-n-ruby-11">{error}</p>}

                    {playback && <QueueList queue={queue} busyAction={busyAction} run={run} />}
                </>
            )}
        </div>
    );
}

interface QueueListProps {
    queue: QueuedVideo[];
    busyAction: ScreenAction | null;
    run: (action: ScreenAction, command?: ScreenCommand) => Promise<boolean>;
}

// Hàng chờ kiểu danh sách phát YouTube: mỗi dòng chiếu ngay / ưu tiên / bỏ; bật chế độ chọn để làm với
// nhiều video một lúc (Shift + bấm chọn cả đoạn).
function QueueList({ queue, busyAction, run }: QueueListProps) {
    const [selecting, setSelecting] = useState(false);
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [anchor, setAnchor] = useState<number | null>(null);
    const busy = busyAction !== null;

    // Hàng chờ đổi (người khác thêm, video chuyển) thì vị trí cũ không còn đúng: bỏ chọn.
    const queueKey = queue.map(video => video.videoId).join(',');
    useEffect(() => {
        setSelected(new Set());
        setAnchor(null);
    }, [queueKey]);
    useEffect(() => {
        if (queue.length === 0) setSelecting(false);
    }, [queue.length]);

    const toggle = (index: number, extendRange: boolean) => {
        setSelected(current => {
            const next = new Set(current);
            if (extendRange && anchor !== null) {
                const [from, to] = anchor < index ? [anchor, index] : [index, anchor];
                for (let position = from; position <= to; position++) next.add(position);
            } else if (next.has(index)) {
                next.delete(index);
            } else {
                next.add(index);
            }
            return next;
        });
        setAnchor(index);
    };

    const allSelected = queue.length > 0 && selected.size === queue.length;
    const indexes = [...selected].sort((first, second) => first - second);
    const finishSelecting = () => {
        setSelecting(false);
        setSelected(new Set());
    };
    const applyToSelected = (action: 'prioritize' | 'remove') => void run(action, { indexes }).then(done => done && finishSelecting());
    const rowButton = (icon: string, label: string, onClick: () => void) => (
        <Button xs slate ghost icon={icon} aria-label={label} title={label} onClick={onClick} disabled={busy} />
    );

    return (
        <section className="flex flex-col gap-1">
            <div className="flex min-h-8 items-center gap-2">
                {selecting ? (
                    <>
                        <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={() => setSelected(allSelected ? new Set() : new Set(queue.map((_, index) => index)))}
                            aria-label={t('THEATER.ROOM.SCREEN.SELECT_ALL')}
                            title={t('THEATER.ROOM.SCREEN.SELECT_ALL')}
                            className="size-4 shrink-0 accent-n-brand"
                        />
                        <p className="min-w-0 flex-1 truncate text-sm text-n-slate-12">{t('THEATER.ROOM.SCREEN.SELECTED', { count: selected.size })}</p>
                        <Button xs slate faded icon="i-lucide-arrow-up-to-line" label={t('THEATER.ROOM.SCREEN.PRIORITIZE')} disabled={busy || selected.size === 0} isLoading={busyAction === 'prioritize'} onClick={() => applyToSelected('prioritize')} />
                        <Button xs ruby faded icon="i-lucide-trash-2" aria-label={t('THEATER.ROOM.SCREEN.REMOVE_SELECTED')} title={t('THEATER.ROOM.SCREEN.REMOVE_SELECTED')} disabled={busy || selected.size === 0} isLoading={busyAction === 'remove'} onClick={() => applyToSelected('remove')} />
                        <Button xs slate ghost label={t('THEATER.ROOM.SCREEN.DONE')} onClick={finishSelecting} />
                    </>
                ) : (
                    <>
                        <p className="min-w-0 flex-1 text-sm font-medium text-n-slate-12">
                            {t('THEATER.ROOM.SCREEN.UP_NEXT_TITLE')}
                            <span className="ms-1.5 text-n-slate-10 tabular-nums">{queue.length}</span>
                        </p>
                        {queue.length > 0 && (
                            <>
                                <Button xs slate ghost icon="i-lucide-list-checks" label={t('THEATER.ROOM.SCREEN.SELECT')} onClick={() => setSelecting(true)} />
                                <Button xs slate ghost icon="i-lucide-list-x" label={t('THEATER.ROOM.SCREEN.CLEAR_QUEUE')} isLoading={busyAction === 'clear'} disabled={busy} onClick={() => void run('clear')} />
                            </>
                        )}
                    </>
                )}
            </div>

            {queue.length === 0 ? (
                <p className="rounded-lg bg-n-alpha-1 px-3 py-4 text-center text-xs text-n-slate-10">{t('THEATER.ROOM.SCREEN.QUEUE_EMPTY')}</p>
            ) : (
                <ol className="-mx-2 flex flex-col">
                    {queue.map((video, index) => {
                        const isChecked = selected.has(index);
                        return (
                            <li
                                key={`${index}-${video.videoId}`}
                                className={`group flex items-center gap-2 rounded-lg px-2 py-1.5 ${isChecked ? 'bg-n-alpha-3' : 'hover:bg-n-alpha-2'} ${selecting ? 'cursor-pointer' : ''}`}
                                onClick={selecting ? event => toggle(index, event.shiftKey) : undefined}
                            >
                                {selecting ? (
                                    <input
                                        type="checkbox"
                                        checked={isChecked}
                                        readOnly
                                        tabIndex={-1}
                                        aria-label={titleOf(video)}
                                        className="pointer-events-none size-4 w-5 shrink-0 accent-n-brand"
                                    />
                                ) : (
                                    <span className="w-5 shrink-0 text-center text-xs tabular-nums text-n-slate-10">{index + 1}</span>
                                )}
                                <img src={thumbnailOf(video.videoId)} alt="" className="aspect-video w-16 shrink-0 rounded object-cover" />
                                <span className="line-clamp-2 min-w-0 flex-1 text-sm text-n-slate-12">{titleOf(video)}</span>
                                {!selecting && (
                                    <span className="flex shrink-0 items-center md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                                        {rowButton('i-lucide-play', t('THEATER.ROOM.SCREEN.PLAY_NOW'), () => void run('jump', { index }))}
                                        {index > 0 && rowButton('i-lucide-arrow-up-to-line', t('THEATER.ROOM.SCREEN.PLAY_NEXT'), () => void run('prioritize', { indexes: [index] }))}
                                        {rowButton('i-lucide-x', t('THEATER.ROOM.SCREEN.REMOVE'), () => void run('remove', { indexes: [index] }))}
                                    </span>
                                )}
                            </li>
                        );
                    })}
                </ol>
            )}
        </section>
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
        <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm text-n-slate-12">
                <span className="i-lucide-captions size-4 shrink-0 text-n-slate-11" aria-hidden />
                <span className="shrink-0">{t('THEATER.ROOM.SCREEN.CAPTIONS')}</span>
                <select
                    value={preference.languageCode ?? CAPTIONS_OFF}
                    onChange={event => update({ languageCode: event.target.value || null })}
                    disabled={tracks.length === 0}
                    className="field-surface h-9 min-w-0 flex-1 rounded-lg py-0 ps-3 text-sm leading-normal text-n-slate-12 outline-none disabled:opacity-60"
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
