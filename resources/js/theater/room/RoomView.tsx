import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { router } from '@inertiajs/react';

import Button from 'dashboard/components-next/button/Button';
import Avatar from 'dashboard/components-next/avatar/Avatar';
import { useIsSmallScreen } from 'dashboard/composables/useViewportWidth';
import { avatarSeed } from 'shared/avatar/avatarSeed';
import { copyTextToClipboard } from 'shared/helpers/clipboard';
import Loader from 'shared/components/loader/Loader';

import { t } from '../../i18n';
import { theaterDock } from '../dock/theaterDock';
import type { DockedRoom, DockMode } from '../dock/theaterDock';
import { EMOTE_SYMBOL } from '../engine/Avatar';
import HudButton from '../hud/HudButton';
import ScreenPanel from '../hud/ScreenPanel';
import type { EmoteName } from '../types';
import { useTheaterSession } from '../useTheaterSession';
import { useMiniWindowDrag } from './useMiniWindowDrag';
import type { SessionStatus } from '../useTheaterSession';
import { venueName } from '../venueText';

interface RoomViewProps {
    entry: DockedRoom;
    mode: DockMode;
}

const EMOTES: EmoteName[] = ['wave', 'clap', 'laugh', 'jump', 'heart'];
const NOTICE_MS = 3000;
const HINT_MS = 7000;
const MAX_VISIBLE_FACES = 4;

const STATUS_TEXT: Record<Exclude<SessionStatus, 'ready'>, string> = {
    loading: 'THEATER.ROOM.LOADING',
    failed: 'THEATER.ROOM.LOAD_FAILED',
    replaced: 'THEATER.ROOM.REPLACED',
};
const STATUS_ICON: Record<Exclude<SessionStatus, 'ready'>, string> = {
    loading: '',
    failed: 'i-lucide-box',
    replaced: 'i-lucide-app-window',
};

const hudSurface = 'rounded-xl bg-n-surface-floating/90 shadow-overlay backdrop-blur';

// Phòng đang ở: toàn màn hình ở trang phòng, thu nhỏ thành cửa sổ góc màn hình khi đi trang khác.
export default function RoomView({ entry, mode }: RoomViewProps) {
    const { room, venue, snapshot, me } = entry;
    const isMini = mode === 'mini';
    const containerRef = useRef<HTMLDivElement>(null);
    const session = useTheaterSession(containerRef, { room, venue, snapshot, me });
    // Điện thoại: nút đầu phòng chỉ còn icon để tên phòng không bị cắt.
    const isSmallScreen = useIsSmallScreen();
    const [screenPanelOpen, setScreenPanelOpen] = useState(false);
    const [draft, setDraft] = useState('');
    const [hintVisible, setHintVisible] = useState(true);
    const [copied, setCopied] = useState(false);
    const miniDrag = useMiniWindowDrag();

    const { setInteractive } = session;
    useEffect(() => setInteractive(!isMini), [isMini, setInteractive]);

    const leaveRoom = () => {
        theaterDock.close();
        router.visit(entry.lobbyUrl);
    };
    const minimize = () => router.visit(theaterDock.returnUrl() ?? entry.homeUrl);
    const expand = () => router.visit(entry.roomUrl);
    const { notice, clearNotice } = session;

    useEffect(() => {
        if (!notice) return;
        const timer = window.setTimeout(clearNotice, NOTICE_MS);
        return () => window.clearTimeout(timer);
    }, [notice, clearNotice]);

    useEffect(() => {
        if (session.status !== 'ready') return;
        const timer = window.setTimeout(() => setHintVisible(false), HINT_MS);
        return () => window.clearTimeout(timer);
    }, [session.status]);

    const submitSay = (event: FormEvent) => {
        event.preventDefault();
        session.say(draft);
        setDraft('');
    };

    const copyInvite = () => {
        if (!room.inviteUrl) return;
        void copyTextToClipboard(room.inviteUrl).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), NOTICE_MS);
        });
    };

    const visibleFaces = session.people.slice(0, MAX_VISIBLE_FACES);
    const nameOf = (userId: number) => session.people.find(person => person.id === userId)?.name ?? '';

    return (
        <div
            className={
                isMini
                    ? `fixed z-40 aspect-video w-[min(20rem,calc(100vw-1.5rem))] touch-none select-none overflow-hidden rounded-xl bg-[#07070c] text-n-slate-12 shadow-overlay ${miniDrag.cornerClass} ${miniDrag.isDragging ? 'cursor-grabbing' : 'cursor-grab'}`
                    : 'fixed inset-0 z-40 overflow-hidden bg-[#07070c] text-n-slate-12'
            }
            style={isMini ? miniDrag.style : undefined}
            {...(isMini ? miniDrag.handlers : {})}
        >
            <div ref={containerRef} className={`absolute inset-0 isolate ${isMini ? 'pointer-events-none' : ''}`} />

            {isMini && (
                <MiniBar
                    title={venueName(venue.key)}
                    peopleCount={session.people.length}
                    microphone={session.voiceStatus === 'ready' ? { on: session.microphoneOn, toggle: session.toggleMicrophone } : null}
                    soundBlocked={session.autoplayBlocked}
                    onUnmute={session.unmute}
                    onExpand={expand}
                    onLeave={leaveRoom}
                />
            )}

            {session.status !== 'ready' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-n-surface-canvas px-6 text-center">
                    {session.status === 'loading' ? <Loader size={28} /> : <span className={`${STATUS_ICON[session.status]} size-8 text-n-slate-10`} aria-hidden />}
                    <p className="text-sm text-n-slate-11">{t(STATUS_TEXT[session.status])}</p>
                    {session.status === 'failed' && <Button label={t('THEATER.ROOM.BACK')} onClick={() => leaveRoom()} />}
                    {session.status === 'replaced' && <Button label={t('THEATER.ROOM.USE_HERE')} onClick={() => window.location.reload()} />}
                </div>
            )}

            {session.status === 'ready' && !isMini && (
                <>
                    <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 md:p-4">
                        <div className={`pointer-events-auto flex min-w-0 items-center gap-2 p-1.5 pe-3 ${hudSurface}`}>
                            <Button slate ghost className="size-10 shrink-0" icon="i-lucide-arrow-left" aria-label={t('THEATER.ROOM.BACK')} title={t('THEATER.ROOM.BACK')} onClick={() => leaveRoom()} />
                            <div className="min-w-0">
                                <p className="truncate text-sm font-medium">{venueName(venue.key)}</p>
                                <p className="truncate text-xs text-n-slate-11">
                                    {isSmallScreen
                                        ? `${t(room.isPrivate ? 'THEATER.ROOM.PRIVATE_SHORT' : 'THEATER.ROOM.PUBLIC_SHORT')} · ${t('THEATER.ROOM.PEOPLE_SHORT', { count: session.people.length })}`
                                        : `${t(room.isPrivate ? 'THEATER.ROOM.PRIVATE_BADGE' : 'THEATER.ROOM.PUBLIC_BADGE')} · ${t('THEATER.PEOPLE_HERE', { count: session.people.length })}`}
                                </p>
                            </div>
                            <div className="ms-1 hidden -space-x-2 sm:flex">
                                {visibleFaces.map(person => (
                                    <Avatar key={person.id} name={person.name} src={person.avatarUrl ?? ''} seed={avatarSeed('user', person.id)} size={24} roundedFull />
                                ))}
                            </div>
                        </div>

                        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
                            <HudButton icon="i-lucide-picture-in-picture-2" aria-label={t('THEATER.ROOM.MINIMIZE')} title={t('THEATER.ROOM.MINIMIZE')} onClick={minimize} />
                            {room.inviteUrl && (
                                <HudButton
                                    icon={copied ? 'i-lucide-check' : 'i-lucide-link'}
                                    label={isSmallScreen ? undefined : t(copied ? 'THEATER.ROOM.INVITE_COPIED' : 'THEATER.ROOM.COPY_INVITE')}
                                    aria-label={t(copied ? 'THEATER.ROOM.INVITE_COPIED' : 'THEATER.ROOM.COPY_INVITE')}
                                    onClick={copyInvite}
                                />
                            )}
                            {session.voiceStatus === 'ready' && (
                                <HudButton
                                    icon={session.microphoneOn ? 'i-lucide-mic' : 'i-lucide-mic-off'}
                                    active={session.microphoneOn}
                                    aria-label={t(session.microphoneOn ? 'THEATER.ROOM.MIC_OFF' : 'THEATER.ROOM.MIC_ON')}
                                    title={t(session.microphoneOn ? 'THEATER.ROOM.MIC_OFF' : 'THEATER.ROOM.MIC_ON')}
                                    aria-pressed={session.microphoneOn}
                                    onClick={session.toggleMicrophone}
                                />
                            )}
                            <HudButton
                                icon={session.viewMode === 'first' ? 'i-lucide-person-standing' : 'i-lucide-scan-eye'}
                                aria-label={t(session.viewMode === 'first' ? 'THEATER.ROOM.VIEW_THIRD' : 'THEATER.ROOM.VIEW_FIRST')}
                                title={t(session.viewMode === 'first' ? 'THEATER.ROOM.VIEW_THIRD' : 'THEATER.ROOM.VIEW_FIRST')}
                                onClick={session.toggleViewMode}
                            />
                            <HudButton
                                icon={session.muted ? 'i-lucide-volume-x' : 'i-lucide-volume-2'}
                                aria-label={t(session.muted ? 'THEATER.ROOM.UNMUTE' : 'THEATER.ROOM.MUTE')}
                                title={t(session.muted ? 'THEATER.ROOM.UNMUTE' : 'THEATER.ROOM.MUTE')}
                                onClick={session.toggleMuted}
                            />
                            <HudButton
                                icon="i-lucide-tv"
                                active={screenPanelOpen}
                                label={isSmallScreen ? undefined : t('THEATER.ROOM.SCREEN.BUTTON')}
                                aria-label={t('THEATER.ROOM.SCREEN.BUTTON')}
                                aria-expanded={screenPanelOpen}
                                onClick={() => setScreenPanelOpen(open => !open)}
                            />
                        </div>
                    </header>

                    {screenPanelOpen && (
                        <div className={`absolute end-3 top-[4.75rem] w-[min(22rem,calc(100vw-1.5rem))] md:top-16 p-4 md:end-4 ${hudSurface}`}>
                            <ScreenPanel
                                screens={venue.screens}
                                playbacks={session.screens}
                                mySeatId={session.mySeatId}
                                myId={me.id}
                                canShare={session.voiceStatus === 'ready'}
                                nameOf={nameOf}
                                progressOf={session.screenProgress}
                                onAction={session.runScreenAction}
                            />
                        </div>
                    )}

                    {(session.autoplayBlocked || notice || (hintVisible && !screenPanelOpen)) && (
                        <div className="pointer-events-none absolute inset-x-0 top-20 flex justify-center px-3">
                            {session.autoplayBlocked ? (
                                <button type="button" onClick={session.unmute} className={`pointer-events-auto flex items-center gap-2 px-4 py-2 text-sm ${hudSurface}`}>
                                    <span className="i-lucide-volume-2 size-4 text-n-blue-11" aria-hidden />
                                    {t('THEATER.ROOM.AUTOPLAY_BLOCKED')}
                                </button>
                            ) : (
                                <p className={`max-w-md px-4 py-2 text-center text-sm text-n-slate-11 ${hudSurface}`}>
                                    {notice ?? t(isSmallScreen ? 'THEATER.ROOM.HINT_TOUCH' : 'THEATER.ROOM.HINT')}
                                </p>
                            )}
                        </div>
                    )}

                    <footer className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:flex-row md:justify-center md:p-4">
                        <div className={`pointer-events-auto flex items-center gap-1 p-1.5 ${hudSurface}`}>
                            {EMOTES.map(emote => (
                                <button
                                    key={emote}
                                    type="button"
                                    onClick={() => session.emote(emote)}
                                    aria-label={t(`THEATER.ROOM.EMOTES.${emote.toUpperCase()}`)}
                                    title={t(`THEATER.ROOM.EMOTES.${emote.toUpperCase()}`)}
                                    className="flex size-11 items-center justify-center rounded-lg text-xl transition hover:bg-n-alpha-2 active:scale-90"
                                >
                                    {EMOTE_SYMBOL[emote]}
                                </button>
                            ))}
                            {session.mySeatId && (
                                <Button className="ms-1 h-11" slate faded icon="i-lucide-arrow-up-from-line" label={t('THEATER.ROOM.STAND_UP')} onClick={session.standUp} />
                            )}
                        </div>
                        <form onSubmit={submitSay} className={`pointer-events-auto flex w-full max-w-md items-center gap-1 p-1.5 ${hudSurface}`}>
                            <input
                                value={draft}
                                onChange={event => setDraft(event.target.value)}
                                maxLength={140}
                                placeholder={t('THEATER.ROOM.SAY_PLACEHOLDER')}
                                className="h-11 min-w-0 flex-1 rounded-lg bg-transparent px-3 text-sm outline-none placeholder:text-n-slate-10"
                            />
                            <Button className="h-11" icon="i-lucide-send-horizontal" aria-label={t('THEATER.ROOM.SEND')} title={t('THEATER.ROOM.SEND')} type="submit" disabled={!draft.trim()} />
                        </form>
                    </footer>
                </>
            )}
        </div>
    );
}

interface MiniBarProps {
    title: string;
    peopleCount: number;
    microphone: { on: boolean; toggle: () => void } | null;
    soundBlocked: boolean;
    onUnmute: () => void;
    onExpand: () => void;
    onLeave: () => void;
}

const miniButton = 'flex size-9 items-center justify-center rounded-lg bg-[rgba(0,0,0,0.55)] text-white transition hover:bg-[rgba(0,0,0,0.75)]';

// Cửa sổ thu nhỏ: bấm vào hình để quay lại phòng; tên phòng, mic và nút rời phòng nằm trên cùng.
function MiniBar({ title, peopleCount, microphone, soundBlocked, onUnmute, onExpand, onLeave }: MiniBarProps) {
    return (
        <>
            <button type="button" onClick={onExpand} aria-label={t('THEATER.ROOM.EXPAND')} className="absolute inset-0 cursor-[inherit]" />
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-[rgba(0,0,0,0.6)] to-transparent p-2">
                <div className="min-w-0 text-white">
                    <p className="truncate text-sm font-medium">{title}</p>
                    <p className="truncate text-xs text-white/75">{t('THEATER.ROOM.PEOPLE_SHORT', { count: peopleCount })}</p>
                </div>
                <div className="pointer-events-auto flex shrink-0 gap-1">
                    {soundBlocked && (
                        <button type="button" className={`${miniButton} bg-n-brand hover:bg-n-brand`} aria-label={t('THEATER.ROOM.AUTOPLAY_BLOCKED')} title={t('THEATER.ROOM.AUTOPLAY_BLOCKED')} onClick={onUnmute}>
                            <span className="i-lucide-volume-x size-4" aria-hidden />
                        </button>
                    )}
                    {microphone && (
                        <button
                            type="button"
                            className={`${miniButton} ${microphone.on ? 'bg-n-brand hover:bg-n-brand' : ''}`}
                            aria-label={t(microphone.on ? 'THEATER.ROOM.MIC_OFF' : 'THEATER.ROOM.MIC_ON')}
                            title={t(microphone.on ? 'THEATER.ROOM.MIC_OFF' : 'THEATER.ROOM.MIC_ON')}
                            aria-pressed={microphone.on}
                            onClick={microphone.toggle}
                        >
                            <span className={`${microphone.on ? 'i-lucide-mic' : 'i-lucide-mic-off'} size-4`} aria-hidden />
                        </button>
                    )}
                    <button type="button" className={miniButton} aria-label={t('THEATER.ROOM.EXPAND')} title={t('THEATER.ROOM.EXPAND')} onClick={onExpand}>
                        <span className="i-lucide-maximize-2 size-4" aria-hidden />
                    </button>
                    <button type="button" className={miniButton} aria-label={t('THEATER.ROOM.BACK')} title={t('THEATER.ROOM.BACK')} onClick={onLeave}>
                        <span className="i-lucide-x size-4" aria-hidden />
                    </button>
                </div>
            </div>
        </>
    );
}
