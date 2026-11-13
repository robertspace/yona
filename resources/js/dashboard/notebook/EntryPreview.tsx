import type { CSSProperties, ReactNode } from 'react';

import Popover from 'dashboard/components-next/popover/Popover';
import type { CalendarEntry } from './calendarEntry';
import EventPreviewCard from './EventPreview';
import { NotePreviewCard } from './NotePreview';

// Thẻ xem nhanh đóng ngay khi nhấn chuột ra ngoài, nhưng cú bấm đó vẫn đi xuống ô lịch bên dưới. Lịch hỏi
// hàm này để cú bấm vừa dùng để đóng thẻ không tạo thêm ghi chú mới.
const DISMISS_CLICK_WINDOW_MS = 500;
let previewDismissedAt = 0;

export const isClosingPreviewClick = () => performance.now() - previewDismissedAt < DISMISS_CLICK_WINDOW_MS;

// Bọc một thẻ/thanh trên lịch: bấm vào là hiện thẻ xem nhanh của ghi chú hay sự kiện đó.
// Máy tính nổi cạnh thẻ, điện thoại thành hộp giữa màn (theo Popover dùng chung). Click dừng ở đây,
// không xuống ô ngày bên dưới (ô ngày bấm vào là tạo ghi chú mới).
export default function EntryPreview({
    entry,
    className,
    style,
    children,
}: {
    entry: CalendarEntry;
    className: string;
    style?: CSSProperties;
    children: ReactNode;
}) {
    return (
        <span className={className} style={style} onClick={event => event.stopPropagation()}>
            <Popover
                align="start"
                triggerClassName="flex min-w-0 flex-1"
                onHide={() => {
                    previewDismissedAt = performance.now();
                }}
                trigger={() => children}
                content={({ hide }) =>
                    entry.kind === 'note' ? <NotePreviewCard note={entry.note} hide={hide} /> : <EventPreviewCard event={entry.event} calendar={entry.calendar} hide={hide} />
                }
            />
        </span>
    );
}
