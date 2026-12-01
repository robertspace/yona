import { deleteJson, getJson, postJson, putJson, xsrfToken } from 'dashboard/helper/apiClient';

import type { RoomEffect, ScreenAction, ScreenPlayback, VenueSummary } from './types';

const API_ROOT = '/api/v1/theater';

const roomUrl = (roomId: string, path: string) => `${API_ROOT}/rooms/${encodeURIComponent(roomId)}/${path}`;

export const fetchVenueSummaries = () => getJson<{ venues: VenueSummary[] }>(`${API_ROOT}/venues`).then(response => response.venues);

export const openPrivateRoom = (venueKey: string) => postJson<{ code: string }>(`${API_ROOT}/venues/${venueKey}/private_rooms`, {});

export const sendHeartbeat = (roomId: string) => postJson<{ serverNow: number }>(roomUrl(roomId, 'heartbeat'), {});

export interface MediaTicket {
    server_url: string;
    token: string;
}

export const fetchMediaTicket = (roomId: string) => postJson<{ ticket: MediaTicket | null }>(roomUrl(roomId, 'media_ticket'), {}).then(response => response.ticket);

export const claimSeat = (roomId: string, seatId: string) => postJson(roomUrl(roomId, `seats/${seatId}`), {});

export const releaseSeat = (roomId: string) => deleteJson(roomUrl(roomId, 'seat'));

export interface ScreenCommand {
    url?: string;
    videoIds?: string[];
    seconds?: number;
    index?: number;
    indexes?: number[];
    after?: number;
}

export const controlScreen = (roomId: string, screenId: string, action: ScreenAction, command: ScreenCommand = {}) =>
    putJson<{ state: ScreenPlayback | null; serverNow: number }>(roomUrl(roomId, `screens/${screenId}`), { action, ...command });

// Hiệu ứng trang trí cả phòng (rung ghế, đổi đèn): không có trạng thái để trả về, chỉ phát cho mọi người.
export const triggerRoomEffect = (roomId: string, effect: RoomEffect) => postJson(roomUrl(roomId, 'effects'), { effect });

// Rời phòng lúc đóng tab: request phải sống sót qua lúc trang bị huỷ nên dùng fetch keepalive.
export function leaveRoomOnUnload(roomId: string): void {
    void fetch(roomUrl(roomId, 'leave'), {
        method: 'POST',
        keepalive: true,
        credentials: 'same-origin',
        headers: { 'X-XSRF-TOKEN': xsrfToken(), Accept: 'application/json' },
    }).catch(() => undefined);
}
