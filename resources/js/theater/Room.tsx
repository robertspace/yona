import { useEffect } from 'react';
import { Head, usePage } from '@inertiajs/react';

import { accountScopedUrl } from 'dashboard/helper/URLHelper';
import type { DashboardPageProps } from 'dashboard/types';

import { t } from '../i18n';
import { theaterDock } from './dock/theaterDockStore';
import type { RoomSnapshot, TheaterPerson, TheaterRoomInfo, VenueLayout } from './types';
import { venueName } from './venueText';

interface RoomPageProps extends DashboardPageProps {
    room: TheaterRoomInfo;
    venue: VenueLayout;
    snapshot: RoomSnapshot;
    me: TheaterPerson;
}

// Trang phòng chỉ mở phòng ở lớp nổi của ứng dụng (TheaterDock). Rời trang bằng cách nào khác ngoài
// nút "Rời phòng" thì phòng thu nhỏ xuống góc màn hình, không rớt khỏi phòng.
export default function TheaterRoom() {
    const { room, venue, snapshot, me, currentAccount } = usePage<RoomPageProps>().props;

    useEffect(() => {
        theaterDock.open({ room, venue, snapshot, me, roomUrl: window.location.pathname, lobbyUrl: accountScopedUrl(currentAccount.id, 'theater'), homeUrl: accountScopedUrl(currentAccount.id, 'dashboard') });
        return () => theaterDock.minimize();
        // Mỗi lần vào trang mở phòng một lần; dữ liệu mới về qua realtime.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [room.id]);

    return (
        <div className="fixed inset-0 bg-[#07070c]">
            <Head title={`${venueName(venue.key)} · ${t('THEATER.TITLE')}`} />
        </div>
    );
}
