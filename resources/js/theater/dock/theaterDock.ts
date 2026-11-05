import { useSyncExternalStore } from 'react';

import type { RoomSnapshot, TheaterPerson, TheaterRoomInfo, VenueLayout } from '../types';

// Phòng đang ở, sống ở gốc ứng dụng chứ không trong trang: thu nhỏ rạp rồi đi xem tin nhắn thì vẫn ngồi
// trong phòng (nghe thoại, xem màn chiếu ở cửa sổ nhỏ góc màn hình), bấm phóng to là quay lại.

export interface DockedRoom {
    room: TheaterRoomInfo;
    venue: VenueLayout;
    snapshot: RoomSnapshot;
    me: TheaterPerson;
    roomUrl: string;
    lobbyUrl: string;
    // Thu nhỏ khi chưa đi trang nào khác thì về hộp thư.
    homeUrl: string;
}

export type DockMode = 'full' | 'mini';

interface DockState {
    entry: DockedRoom | null;
    mode: DockMode;
}

let state: DockState = { entry: null, mode: 'full' };
// Trang gần nhất ngoài Theater: thu nhỏ rạp thì quay về đó (thường là hộp thư).
let outsideUrl: string | null = null;
const listeners = new Set<() => void>();

function update(next: DockState): void {
    state = next;
    listeners.forEach(listener => listener());
}

export const theaterDock = {
    // Vào trang phòng: cùng phòng đang thu nhỏ thì phóng to lại, giữ nguyên kết nối; phòng khác thì đổi phòng.
    open(entry: DockedRoom): void {
        update({ entry: state.entry?.room.id === entry.room.id ? state.entry : entry, mode: 'full' });
    },
    minimize(): void {
        if (state.entry) update({ ...state, mode: 'mini' });
    },
    close(): void {
        update({ entry: null, mode: 'full' });
    },
    current(): DockState {
        return state;
    },
    rememberPage(url: string): void {
        if (!new URL(url, window.location.origin).pathname.includes('/theater')) outsideUrl = url;
    },
    returnUrl(): string | null {
        return outsideUrl;
    },
};

export function useTheaterDock(): DockState {
    return useSyncExternalStore(
        listener => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => state,
    );
}
