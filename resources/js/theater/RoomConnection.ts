import type Echo from 'laravel-echo';

import { createEcho } from 'dashboard/realtime/echo';

import { leaveRoomOnUnload, sendHeartbeat } from './api';
import type { PeerMessage, RoomEffect, ScreenPlayback, TheaterPerson, TheaterRoomInfo } from './types';

export interface RoomHandlers {
    onPresent: (people: TheaterPerson[]) => void;
    onJoin: (person: TheaterPerson) => void;
    onLeave: (person: TheaterPerson) => void;
    onPeerMessage: (fromId: number, message: PeerMessage) => void;
    onSeatChanged: (seatId: string, userId: number | null) => void;
    onScreenChanged: (screenId: string, state: ScreenPlayback | null) => void;
    onEffectTriggered: (effect: RoomEffect) => void;
    onServerTime: (serverNow: number) => void;
    onReplaced: () => void;
}

const PEER_EVENT = 'peer';

interface PresenceChannelHandle {
    here(callback: (people: TheaterPerson[]) => void): PresenceChannelHandle;
    joining(callback: (person: TheaterPerson) => void): PresenceChannelHandle;
    leaving(callback: (person: TheaterPerson) => void): PresenceChannelHandle;
    listen(event: string, callback: (payload: Record<string, unknown>) => void): PresenceChannelHandle;
    listenForWhisper(event: string, callback: (payload: { from: number; message: PeerMessage }) => void): PresenceChannelHandle;
    whisper(event: string, payload: { from: number; message: PeerMessage }): PresenceChannelHandle;
}

// Kết nối một phòng: kênh presence (ai đang ở đây), sự kiện máy chủ (ghế, màn chiếu), tin nhắn trực
// tiếp giữa các máy (đi lại, cảm xúc, bóng thoại) và nhịp tim giữ chỗ trong phòng.
export class RoomConnection {
    private echo: Echo<'reverb'> | null = null;
    private channel: PresenceChannelHandle | null = null;
    private heartbeatTimer: number | null = null;
    private readonly unloadListener = () => leaveRoomOnUnload(this.room.id);
    // Mỗi tab một mã phiên, để nhận ra cùng một người đang mở phòng ở nhiều tab.
    private readonly session = crypto.randomUUID();

    constructor(
        private readonly room: TheaterRoomInfo,
        private readonly me: TheaterPerson,
        private readonly handlers: RoomHandlers,
    ) {}

    connect(): void {
        this.echo = createEcho();
        const channel = this.echo.join(this.room.channel) as unknown as PresenceChannelHandle;
        this.channel = channel
            .here(people => {
                this.send({ type: 'takeover', session: this.session });
                this.handlers.onPresent(people);
            })
            .joining(person => this.handlers.onJoin(person))
            .leaving(person => this.handlers.onLeave(person))
            .listen('.seat.changed', payload => this.handlers.onSeatChanged(payload.seatId as string, (payload.userId as number | null) ?? null))
            .listen('.screen.changed', payload =>
                this.handlers.onScreenChanged(payload.screenId as string, (payload.state as ScreenPlayback | null) ?? null),
            )
            .listen('.effect.triggered', payload => this.handlers.onEffectTriggered(payload.effect as RoomEffect))
            .listenForWhisper(PEER_EVENT, payload => {
                if (payload.from === this.me.id) {
                    // Cùng người mở phòng ở tab khác: tab mở sau giành quyền, tab này rút ra.
                    if (payload.message.type === 'takeover' && payload.message.session !== this.session) this.handlers.onReplaced();
                    return;
                }
                this.handlers.onPeerMessage(payload.from, payload.message);
            });

        this.heartbeatTimer = window.setInterval(() => {
            sendHeartbeat(this.room.id)
                .then(response => this.handlers.onServerTime(response.serverNow))
                .catch(() => undefined);
        }, this.room.heartbeatSeconds * 1000);
        window.addEventListener('pagehide', this.unloadListener);
    }

    send(message: PeerMessage): void {
        this.channel?.whisper(PEER_EVENT, { from: this.me.id, message });
    }

    disconnect(): void {
        if (this.heartbeatTimer !== null) window.clearInterval(this.heartbeatTimer);
        window.removeEventListener('pagehide', this.unloadListener);
        leaveRoomOnUnload(this.room.id);
        this.echo?.leave(this.room.channel);
        this.echo?.disconnect();
        this.echo = null;
        this.channel = null;
    }
}
