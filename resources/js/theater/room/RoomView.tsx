import { useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';

import Button from 'dashboard/components-next/button/Button';
import { useIsSmallScreen } from 'dashboard/composables/useViewportWidth';
import { copyTextToClipboard } from 'shared/helpers/clipboard';
import Loader from 'shared/components/loader/Loader';

import { t } from '../../i18n';
import { theaterDock } from '../dock/theaterDockStore';
import type { DockedRoom, DockMode } from '../dock/theaterDockStore';
import ChatPanel from '../hud/ChatPanel';
import ScreenPanel from '../hud/ScreenPanel';
import { MyCharacter } from '../MyCharacter';
import { MAX_SAY_LENGTH, useTheaterSession } from '../useTheaterSession';
import ScreenCrack from '../hud/ScreenCrack';
import TouchJoystick from '../hud/TouchJoystick';
import RoomControlBar, { JumpButton, SeatButton } from './RoomControlBar';
import RoomSidebar from './RoomSidebar';
import type { SidebarTab } from './RoomSidebar';
import { useMiniWindowDrag } from './useMiniWindowDrag';
import type { SessionStatus } from '../useTheaterSession';
import { venueName } from '../venueText';

interface RoomViewProps {
    entry: DockedRoom;
    mode: DockMode;
}

const NOTICE_MS = 3000;
const EJECT_AFTER_SUPER_JUMP_MS = 1800;
const HINT_MS = 7000;
// Máy tính: thanh bên cố định cạnh cảnh 3D, cảnh co lại nhường chỗ. Điện thoại: thanh bên là tấm trượt phủ lên cảnh.
const STAGE_END_WITH_SIDEBAR = 'end-0 md:end-[22rem] xl:end-[25rem]';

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
    const [sidebarOpen, setSidebarOpen] = useState(() => !isSmallScreen);
    const [sidebarTab, setSidebarTab] = useState<SidebarTab>('screen');
    const [lastSeenChatId, setLastSeenChatId] = useState(0);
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

    // Siêu nhảy: bay vọt khỏi khung hình, màn hình nứt, rồi văng hẳn ra sảnh.
    const { screenCrackAt } = session;
    useEffect(() => {
        if (screenCrackAt === null) return;
        const timer = window.setTimeout(() => {
            theaterDock.markEjected();
            leaveRoom();
        }, EJECT_AFTER_SUPER_JUMP_MS);
        return () => window.clearTimeout(timer);
        // Chỉ hẹn giờ theo cú siêu nhảy; rời phòng dùng đường dẫn sảnh cố định của phòng.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [screenCrackAt]);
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

    const chatVisible = !isMini && sidebarOpen && sidebarTab === 'chat';
    const latestChatId = session.chat.at(-1)?.id ?? 0;
    useEffect(() => {
        if (chatVisible) setLastSeenChatId(latestChatId);
    }, [chatVisible, latestChatId]);
    const unreadChat = chatVisible ? 0 : session.chat.filter(line => line.id > lastSeenChatId && line.userId !== me.id).length;
    const stageEnd = sidebarOpen && !isMini ? STAGE_END_WITH_SIDEBAR : 'end-0';
    const seatControl = { seated: session.mySeatId !== null, canSit: session.nearbySeat !== null, sit: session.sitDown, stand: session.standUp };

    const copyInvite = () => {
        if (!room.inviteUrl) return;
        void copyTextToClipboard(room.inviteUrl).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), NOTICE_MS);
        });
    };

    const nameOf = (userId: number) => session.people.find(person => person.id === userId)?.name ?? '';

    return (
        <div
            className={
                isMini
                    ? `dark fixed z-40 aspect-video [&_p]:mb-0 [&_select]:mb-0 w-[min(20rem,calc(100vw-1.5rem))] touch-none select-none overflow-hidden rounded-xl bg-[#07070c] text-n-slate-12 shadow-overlay ${miniDrag.cornerClass} ${miniDrag.isDragging ? 'cursor-grabbing' : 'cursor-grab'}`
                    : 'dark fixed inset-0 z-40 overflow-hidden [&_p]:mb-0 [&_select]:mb-0 bg-[#07070c] text-n-slate-12'
            }
            style={isMini ? miniDrag.style : undefined}
            {...(isMini ? miniDrag.handlers : {})}
        >
            <div ref={containerRef} className={`absolute inset-y-0 start-0 isolate ${isMini ? 'pointer-events-none end-0' : stageEnd}`} />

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
                    <div className={`pointer-events-none absolute inset-y-0 start-0 ${stageEnd}`}>
                        {session.screenCrackAt !== null && <ScreenCrack at={session.screenCrackAt} />}

                        {(session.autoplayBlocked || notice || (hintVisible && !sidebarOpen)) && (
                            <div className="absolute inset-x-0 top-3 flex justify-center px-3 md:top-4">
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

                        {isSmallScreen && !sidebarOpen && (
                            <div className="absolute inset-x-0 bottom-[7.25rem] flex items-center justify-between px-4">
                                <TouchJoystick onSteer={session.steer} />
                                <div className="flex items-center gap-3">
                                    {!seatControl.seated && <JumpButton onStart={session.startJump} onRelease={session.releaseJump} />}
                                    <SeatButton seat={seatControl} large />
                                </div>
                            </div>
                        )}

                        <RoomControlBar
                            roomName={venueName(venue.key)}
                            roomStatus={t(room.isPrivate ? 'THEATER.ROOM.PRIVATE_SHORT' : 'THEATER.ROOM.PUBLIC_SHORT')}
                            people={session.people}
                            isSmallScreen={isSmallScreen}
                            seat={seatControl}
                            microphone={session.voiceStatus === 'ready' ? { on: session.microphoneOn, toggle: session.toggleMicrophone } : null}
                            viewMode={session.viewMode}
                            muted={session.muted}
                            invite={room.inviteUrl ? { copied, copy: copyInvite } : null}
                            sidebarOpen={sidebarOpen}
                            unreadChat={unreadChat}
                            onEmote={session.emote}
                            onRoomEffect={session.triggerEffect}
                            onToggleView={session.toggleViewMode}
                            onToggleMuted={session.toggleMuted}
                            onMinimize={minimize}
                            onToggleSidebar={() => setSidebarOpen(open => !open)}
                            onLeave={leaveRoom}
                        />
                    </div>

                    {sidebarOpen && (
                        <RoomSidebar
                            tab={sidebarTab}
                            onTabChange={setSidebarTab}
                            unreadChat={unreadChat}
                            onClose={() => setSidebarOpen(false)}
                            screen={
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
                            }
                            chat={<ChatPanel lines={session.chat} people={session.people} maxLength={MAX_SAY_LENGTH} onSay={session.say} />}
                            character={<MyCharacter initialOutfit={me.outfit} />}
                        />
                    )}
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
