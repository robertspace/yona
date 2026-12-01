import { useLayoutEffect, useRef, useState } from 'react';

import Avatar from 'dashboard/components-next/avatar/Avatar';
import { avatarSeed } from 'shared/avatar/avatarSeed';

import { t } from '../../i18n';
import { EMOTE_SYMBOL } from '../engine/Avatar';
import type { ViewMode } from '../engine/TheaterStage';
import HudButton from '../hud/HudButton';
import type { EmoteName, RoomEffect, TheaterPerson } from '../types';

interface RoomControlBarProps {
    roomName: string;
    roomStatus: string;
    people: TheaterPerson[];
    isSmallScreen: boolean;
    seat: SeatControl;
    microphone: { on: boolean; toggle: () => void } | null;
    viewMode: ViewMode;
    muted: boolean;
    invite: { copied: boolean; copy: () => void } | null;
    sidebarOpen: boolean;
    unreadChat: number;
    onEmote: (emote: EmoteName) => void;
    onRoomEffect: (effect: RoomEffect) => void;
    onToggleView: () => void;
    onToggleMuted: () => void;
    onMinimize: () => void;
    onToggleSidebar: () => void;
    onLeave: () => void;
}

export interface SeatControl {
    seated: boolean;
    canSit: boolean;
    sit: () => void;
    stand: () => void;
}

const EMOTES: EmoteName[] = ['wave', 'clap', 'laugh', 'jump', 'heart', 'popcorn'];
// Hiệu ứng trang trí cả phòng cùng thấy, ai cũng bấm được, không cần quyền chủ phòng.
const ROOM_EFFECTS: { effect: RoomEffect; icon: string }[] = [
    { effect: 'shake', icon: 'i-lucide-vibrate' },
    { effect: 'lights', icon: 'i-lucide-lightbulb' },
];
const MAX_VISIBLE_FACES = 3;

// Thanh điều khiển ở đáy cảnh như trình phát video: bên trái là cử chỉ và thiết bị của mình,
// bên phải là cửa sổ, thanh bên và thông tin phòng. Trên cùng để trống cho màn chiếu.
export default function RoomControlBar(props: RoomControlBarProps) {
    const { isSmallScreen } = props;
    const { rowRef, showLabels } = useLabelsWhenRoomy(!isSmallScreen);
    const labelOf = (key: string) => (showLabels ? t(`THEATER.ROOM.BAR.${key}`) : undefined);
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
            <span className="mx-0.5 h-6 w-px shrink-0 bg-n-alpha-3" aria-hidden />
            {ROOM_EFFECTS.map(({ effect, icon }) => (
                <button
                    key={effect}
                    type="button"
                    onClick={() => props.onRoomEffect(effect)}
                    aria-label={t(`THEATER.ROOM.EFFECTS.${effect.toUpperCase()}`)}
                    title={t(`THEATER.ROOM.EFFECTS.${effect.toUpperCase()}`)}
                    className="flex size-10 items-center justify-center rounded-full text-n-slate-12 transition hover:bg-n-alpha-3 active:scale-90"
                >
                    <span className={`${icon} size-5`} aria-hidden />
                </button>
            ))}
            {/* Điện thoại có nút ngồi/đứng lớn cạnh cần điều khiển. */}
            {!isSmallScreen && <SeatButton seat={props.seat} />}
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
                    label={labelOf('MIC')}
                    onClick={props.microphone.toggle}
                />
            )}
            <HudButton
                icon={props.muted ? 'i-lucide-volume-x' : 'i-lucide-volume-2'}
                aria-label={t(props.muted ? 'THEATER.ROOM.UNMUTE' : 'THEATER.ROOM.MUTE')}
                title={t(props.muted ? 'THEATER.ROOM.UNMUTE' : 'THEATER.ROOM.MUTE')}
                label={labelOf('SOUND')}
                onClick={props.onToggleMuted}
            />
            <HudButton
                icon={props.viewMode === 'first' ? 'i-lucide-person-standing' : 'i-lucide-scan-eye'}
                aria-label={t(props.viewMode === 'first' ? 'THEATER.ROOM.VIEW_THIRD' : 'THEATER.ROOM.VIEW_FIRST')}
                title={t(props.viewMode === 'first' ? 'THEATER.ROOM.VIEW_THIRD' : 'THEATER.ROOM.VIEW_FIRST')}
                label={labelOf('VIEW')}
                onClick={props.onToggleView}
            />
        </>
    );

    const leave = (
        <HudButton icon="i-lucide-log-out" variant="danger" aria-label={t('THEATER.ROOM.BACK')} title={t('THEATER.ROOM.BACK')} label={labelOf('LEAVE')} onClick={props.onLeave} />
    );

    const windowControls = (
        <>
            {props.invite && (
                <HudButton
                    icon={props.invite.copied ? 'i-lucide-check' : 'i-lucide-link'}
                    aria-label={t(props.invite.copied ? 'THEATER.ROOM.INVITE_COPIED' : 'THEATER.ROOM.COPY_INVITE')}
                    title={t(props.invite.copied ? 'THEATER.ROOM.INVITE_COPIED' : 'THEATER.ROOM.COPY_INVITE')}
                    label={labelOf(props.invite.copied ? 'INVITE_COPIED' : 'INVITE')}
                    onClick={props.invite.copy}
                />
            )}
            {leave}
            <HudButton
                icon={isSmallScreen ? 'i-lucide-list-video' : props.sidebarOpen ? 'i-lucide-panel-right-close' : 'i-lucide-panel-right-open'}
                active={isSmallScreen && props.sidebarOpen}
                badge={props.sidebarOpen ? 0 : props.unreadChat}
                aria-label={t(props.sidebarOpen ? 'THEATER.ROOM.SIDEBAR.HIDE' : 'THEATER.ROOM.SIDEBAR.SHOW')}
                title={t(props.sidebarOpen ? 'THEATER.ROOM.SIDEBAR.HIDE' : 'THEATER.ROOM.SIDEBAR.SHOW')}
                aria-expanded={props.sidebarOpen}
                label={labelOf('SIDEBAR')}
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

    const minimize = <HudButton icon="i-lucide-picture-in-picture-2" aria-label={t('THEATER.ROOM.MINIMIZE')} title={t('THEATER.ROOM.MINIMIZE')} label={labelOf('MINIMIZE')} onClick={props.onMinimize} />;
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
                        {minimize}
                    </div>
                </div>
            ) : (
                <div ref={rowRef} className="flex items-center gap-1">
                    {expression}
                    {divider}
                    {devices}
                    <span className="min-w-4 flex-1" />
                    {windowControls}
                    {divider}
                    <div className={`max-w-64 ps-1 ${showLabels ? 'shrink-0' : 'min-w-0'}`}>{roomChip}</div>
                    {minimize}
                </div>
            )}
        </div>
    );
}

// Nút có chữ khi thanh đủ rộng; chật (thanh bên mở trên màn nhỏ) thì chỉ còn icon, rê chuột vẫn có tên.
// Nhớ bề rộng cần cho bản có chữ để không bật tắt qua lại khi đang co giãn.
function useLabelsWhenRoomy(enabled: boolean) {
    const rowRef = useRef<HTMLDivElement>(null);
    const [showLabels, setShowLabels] = useState(true);
    const labeledWidth = useRef(0);

    useLayoutEffect(() => {
        const row = rowRef.current;
        if (!enabled || !row) return;
        const fit = () => {
            if (row.scrollWidth > row.clientWidth + 1) {
                labeledWidth.current = Math.max(labeledWidth.current, row.scrollWidth);
                setShowLabels(false);
            } else if (row.clientWidth >= labeledWidth.current) {
                setShowLabels(true);
            }
        };
        const observer = new ResizeObserver(fit);
        observer.observe(row);
        fit();
        return () => observer.disconnect();
    });

    return { rowRef, showLabels: enabled && showLabels };
}

// Ngồi vào ghế trống gần nhất hoặc đứng dậy; phím E làm cùng việc.
export function SeatButton({ seat, large = false }: { seat: SeatControl; large?: boolean }) {
    if (!seat.seated && !seat.canSit) return null;
    const label = t(seat.seated ? 'THEATER.ROOM.STAND_UP' : 'THEATER.ROOM.SIT_DOWN');
    const icon = seat.seated ? 'i-lucide-arrow-up-from-line' : 'i-lucide-armchair';
    const onClick = seat.seated ? seat.stand : seat.sit;
    if (large) {
        return (
            <button
                type="button"
                onClick={onClick}
                aria-label={label}
                className="pointer-events-auto flex size-16 flex-col items-center justify-center gap-0.5 rounded-full bg-n-brand text-white shadow-overlay transition active:scale-95"
            >
                <span className={`${icon} size-6`} aria-hidden />
                <span className="text-[0.625rem] font-medium leading-none">{label}</span>
            </button>
        );
    }
    return (
        <HudButton icon={icon} active={!seat.seated} className="ms-1" label={label} aria-label={label} title={`${label} (${seat.seated ? 'E / Space' : 'E'})`} onClick={onClick} />
    );
}

// Nút nhảy trên điện thoại: giữ để vận sức (nhân vật nhún xuống), thả ra là bật lên.
export function JumpButton({ onStart, onRelease }: { onStart: () => void; onRelease: () => void }) {
    return (
        <button
            type="button"
            aria-label={t('THEATER.ROOM.JUMP')}
            onPointerDown={event => {
                event.currentTarget.setPointerCapture(event.pointerId);
                onStart();
            }}
            onPointerUp={onRelease}
            onPointerCancel={onRelease}
            onContextMenu={event => event.preventDefault()}
            className="pointer-events-auto flex size-16 touch-none select-none flex-col items-center justify-center gap-0.5 rounded-full border border-n-alpha-3 bg-[rgba(0,0,0,0.45)] text-white shadow-overlay backdrop-blur transition active:scale-95"
        >
            <span className="i-lucide-chevrons-up size-6" aria-hidden />
            <span className="text-[0.625rem] font-medium leading-none">{t('THEATER.ROOM.JUMP')}</span>
        </button>
    );
}
