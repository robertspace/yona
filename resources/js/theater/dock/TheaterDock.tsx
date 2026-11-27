import { lazy, Suspense, useEffect } from 'react';
import { router, usePage } from '@inertiajs/react';

import { accountScopedUrl } from 'dashboard/helper/URLHelper';

import type { RoomSnapshot, TheaterPerson, TheaterRoomInfo, VenueLayout } from '../types';
import { theaterDock, useTheaterDock } from './theaterDockStore';

interface RoomPageResponse {
    component: string;
    props: { room: TheaterRoomInfo; venue: VenueLayout; snapshot: RoomSnapshot; me: TheaterPerson; currentAccount: { id: number } };
}

const ROOM_COMPONENT = 'theater/Room';

// Tải lại trang khi phòng đang thu nhỏ: hỏi lại trang phòng dạng dữ liệu Inertia (cùng controller với
// lúc vào phòng) rồi mở lại ở góc màn hình. Phòng đã đóng hoặc hết hạn thì thôi.
async function restoreDockedRoom(version: string | null): Promise<void> {
    const roomUrl = theaterDock.storedRoomUrl();
    if (!roomUrl || window.location.pathname === roomUrl) return;
    try {
        const response = await fetch(roomUrl, {
            credentials: 'same-origin',
            headers: { 'X-Inertia': 'true', 'X-Requested-With': 'XMLHttpRequest', Accept: 'text/html, application/xhtml+xml', ...(version ? { 'X-Inertia-Version': version } : {}) },
        });
        const page = response.ok ? ((await response.json()) as RoomPageResponse) : null;
        if (page?.component !== ROOM_COMPONENT) {
            theaterDock.forgetStoredRoom();
            return;
        }
        const { room, venue, snapshot, me, currentAccount } = page.props;
        theaterDock.restoreMinimized({
            room,
            venue,
            snapshot,
            me,
            roomUrl,
            lobbyUrl: accountScopedUrl(currentAccount.id, 'theater'),
            homeUrl: accountScopedUrl(currentAccount.id, 'dashboard'),
        });
    } catch {
        theaterDock.forgetStoredRoom();
    }
}

// Thư viện 3D chỉ tải khi có phòng đang mở.
const RoomView = lazy(() => import('../room/RoomView'));

// Lớp nổi đặt ở gốc ứng dụng: phòng đang ở hiện toàn màn hình ở trang phòng, thu nhỏ ở góc khi đi trang khác.
export default function TheaterDock() {
    const { entry, mode } = useTheaterDock();
    const { version } = usePage();
    useEffect(() => {
        void restoreDockedRoom(version ?? null);
        // Chỉ khôi phục một lần lúc ứng dụng khởi động.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => {
        theaterDock.rememberPage(window.location.href);
        return router.on('navigate', event => theaterDock.rememberPage(event.detail.page.url));
    }, []);
    if (!entry) return null;

    return (
        <Suspense fallback={null}>
            <RoomView key={entry.room.id} entry={entry} mode={mode} />
        </Suspense>
    );
}
