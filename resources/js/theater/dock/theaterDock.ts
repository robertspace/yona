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

// Nhớ phòng đang ở theo từng tab: tải lại trang khi đang thu nhỏ thì vẫn ở trong phòng.
const STORAGE_KEY = 'theater.dockedRoom';

function update(next: DockState): void {
    state = next;
    try {
        if (next.entry) window.sessionStorage.setItem(STORAGE_KEY, next.entry.roomUrl);
        else window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
        // Trình duyệt chặn lưu: tải lại trang thì rời phòng như trước.
    }
    listeners.forEach(listener => listener());
}

let ejected = false;

function storedRoomUrl(): string | null {
    try {
        return window.sessionStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
}

export const theaterDock = {
    // Vào trang phòng: cùng phòng đang thu nhỏ thì phóng to lại, giữ nguyên kết nối; phòng khác thì đổi phòng.
    open(entry: DockedRoom): void {
        update({ entry: state.entry?.room.id === entry.room.id ? state.entry : entry, mode: 'full' });
    },
    // Mở lại ở dạng thu nhỏ phòng đã ở trước khi tải lại trang (đang ở trang khác).
    restoreMinimized(entry: DockedRoom): void {
        if (!state.entry) update({ entry, mode: 'mini' });
    },
    storedRoomUrl,
    forgetStoredRoom(): void {
        if (!state.entry) update({ entry: null, mode: 'full' });
    },
    minimize(): void {
        if (state.entry) update({ ...state, mode: 'mini' });
    },
    close(): void {
        update({ entry: null, mode: 'full' });
    },
    // Siêu nhảy văng khỏi phòng: sảnh đọc một lần để báo cho người vừa bị văng ra.
    markEjected(): void {
        ejected = true;
    },
    takeEjected(): boolean {
        const wasEjected = ejected;
        ejected = false;
        return wasEjected;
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
