import { lazy, Suspense, useEffect } from 'react';
import { router } from '@inertiajs/react';

import { theaterDock, useTheaterDock } from './theaterDock';

// Thư viện 3D chỉ tải khi có phòng đang mở.
const RoomView = lazy(() => import('../room/RoomView'));

// Lớp nổi đặt ở gốc ứng dụng: phòng đang ở hiện toàn màn hình ở trang phòng, thu nhỏ ở góc khi đi trang khác.
export default function TheaterDock() {
    const { entry, mode } = useTheaterDock();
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
