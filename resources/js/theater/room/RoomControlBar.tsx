import Avatar from 'dashboard/components-next/avatar/Avatar';
import { avatarSeed } from 'shared/avatar/avatarSeed';

import { t } from '../../i18n';
import { EMOTE_SYMBOL } from '../engine/Avatar';
import type { ViewMode } from '../engine/TheaterStage';
import HudButton from '../hud/HudButton';
import type { EmoteName, TheaterPerson } from '../types';

interface RoomControlBarProps {
    roomName: string;
    roomStatus: string;
    people: TheaterPerson[];
    isSmallScreen: boolean;
    seated: boolean;
    microphone: { on: boolean; toggle: () => void } | null;
    viewMode: ViewMode;
    muted: boolean;
    invite: { copied: boolean; copy: () => void } | null;
    sidebarOpen: boolean;
    unreadChat: number;
    onEmote: (emote: EmoteName) => void;
    onStandUp: () => void;
    onToggleView: () => void;
    onToggleMuted: () => void;
    onMinimize: () => void;
    onToggleSidebar: () => void;
    onLeave: () => void;
}

const EMOTES: EmoteName[] = ['wave', 'clap', 'laugh', 'jump', 'heart'];
const MAX_VISIBLE_FACES = 3;

// Thanh điều khiển ở đáy cảnh như trình phát video: bên trái là cử chỉ và thiết bị của mình,
// bên phải là cửa sổ, thanh bên và thông tin phòng. Trên cùng để trống cho màn chiếu.
export default function RoomControlBar(props: RoomControlBarProps) {
    const { isSmallScreen } = props;
    const expression = (
        <div className="flex items-center gap-0.5">
            {EMOTES.map(emote => (
                <button
                    key={emote}
                    type="button"
                    onClick={() => props.onEmote(emote)}
                    aria-label={t(`THEATER.ROOM.EMOTES.${emote.toUpperCase()}`)}
                    title={t(`THEATER.ROOM.EMOTES.${emote.toUpperCase()}`)}
                    className="flex size-10 items-center justify-center rounded-full text-xl leading-none transition hover:bg-n-alpha-3 active:scale-90"
                >
                    {EMOTE_SYMBOL[emote]}
                </button>
            ))}
            {props.seated && <HudButton icon="i-lucide-arrow-up-from-line" label={isSmallScreen ? undefined : t('THEATER.ROOM.STAND_UP')} aria-label={t('THEATER.ROOM.STAND_UP')} title={t('THEATER.ROOM.STAND_UP')} onClick={props.onStandUp} />}
        </div>
    );

    const devices = (
        <>
            {props.microphone && (
                <HudButton
                    icon={props.microphone.on ? 'i-lucide-mic' : 'i-lucide-mic-off'}
                    active={props.microphone.on}
                    aria-label={t(props.microphone.on ? 'THEATER.ROOM.MIC_OFF' : 'THEATER.ROOM.MIC_ON')}
                    title={t(props.microphone.on ? 'THEATER.ROOM.MIC_OFF' : 'THEATER.ROOM.MIC_ON')}
                    aria-pressed={props.microphone.on}
                    onClick={props.microphone.toggle}
                />
            )}
            <HudButton
                icon={props.muted ? 'i-lucide-volume-x' : 'i-lucide-volume-2'}
                aria-label={t(props.muted ? 'THEATER.ROOM.UNMUTE' : 'THEATER.ROOM.MUTE')}
                title={t(props.muted ? 'THEATER.ROOM.UNMUTE' : 'THEATER.ROOM.MUTE')}
                onClick={props.onToggleMuted}
            />
            <HudButton
                icon={props.viewMode === 'first' ? 'i-lucide-person-standing' : 'i-lucide-scan-eye'}
                aria-label={t(props.viewMode === 'first' ? 'THEATER.ROOM.VIEW_THIRD' : 'THEATER.ROOM.VIEW_FIRST')}
                title={t(props.viewMode === 'first' ? 'THEATER.ROOM.VIEW_THIRD' : 'THEATER.ROOM.VIEW_FIRST')}
                onClick={props.onToggleView}
            />
        </>
    );

    const windowControls = (
        <>
            {props.invite && (
                <HudButton
                    icon={props.invite.copied ? 'i-lucide-check' : 'i-lucide-link'}
                    aria-label={t(props.invite.copied ? 'THEATER.ROOM.INVITE_COPIED' : 'THEATER.ROOM.COPY_INVITE')}
                    title={t(props.invite.copied ? 'THEATER.ROOM.INVITE_COPIED' : 'THEATER.ROOM.COPY_INVITE')}
                    onClick={props.invite.copy}
                />
            )}
            <HudButton icon="i-lucide-picture-in-picture-2" aria-label={t('THEATER.ROOM.MINIMIZE')} title={t('THEATER.ROOM.MINIMIZE')} onClick={props.onMinimize} />
            <HudButton
                icon={isSmallScreen ? 'i-lucide-list-video' : props.sidebarOpen ? 'i-lucide-panel-right-close' : 'i-lucide-panel-right-open'}
                active={isSmallScreen && props.sidebarOpen}
                badge={props.sidebarOpen ? 0 : props.unreadChat}
                aria-label={t(props.sidebarOpen ? 'THEATER.ROOM.SIDEBAR.HIDE' : 'THEATER.ROOM.SIDEBAR.SHOW')}
                title={t(props.sidebarOpen ? 'THEATER.ROOM.SIDEBAR.HIDE' : 'THEATER.ROOM.SIDEBAR.SHOW')}
                aria-expanded={props.sidebarOpen}
                onClick={props.onToggleSidebar}
            />
        </>
    );

    const roomChip = (
        <div className="flex min-w-0 items-center gap-2">
            <div className="flex shrink-0 -space-x-2">
                {props.people.slice(0, MAX_VISIBLE_FACES).map(person => (
                    <Avatar key={person.id} name={person.name} src={person.avatarUrl ?? ''} seed={avatarSeed('user', person.id)} size={28} roundedFull />
                ))}
            </div>
            <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-medium text-n-slate-12">{props.roomName}</p>
                <p className="truncate text-xs text-n-slate-11">{`${props.roomStatus} · ${t('THEATER.ROOM.PEOPLE_SHORT', { count: props.people.length })}`}</p>
            </div>
        </div>
    );

    const leave = <HudButton icon="i-lucide-log-out" className="hover:text-n-ruby-11" aria-label={t('THEATER.ROOM.BACK')} title={t('THEATER.ROOM.BACK')} onClick={props.onLeave} />;
    const divider = <span className="mx-1 h-6 w-px shrink-0 bg-n-alpha-3" aria-hidden />;

    return (
        <div className="pointer-events-auto absolute inset-x-0 bottom-0 bg-gradient-to-t from-[rgba(0,0,0,0.85)] via-[rgba(0,0,0,0.5)] to-transparent px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-10 md:px-4 md:pb-3">
            {isSmallScreen ? (
                <div className="flex flex-col gap-1">
                    <div className="flex justify-center">{expression}</div>
                    <div className="flex items-center gap-1">
                        <div className="min-w-0 flex-1">{roomChip}</div>
                        {devices}
                        {windowControls}
                        {leave}
                    </div>
                </div>
            ) : (
                <div className="flex items-center gap-1">
                    {expression}
                    {divider}
                    {devices}
                    <span className="min-w-4 flex-1" />
                    {windowControls}
                    {divider}
                    <div className="min-w-0 max-w-64 ps-1">{roomChip}</div>
                    {leave}
                </div>
            )}
        </div>
    );
}
