import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import ChannelIcon from 'dashboard/components-next/icon/ChannelIcon';
import Icon from 'dashboard/components-next/icon/Icon';
import { formatInLocale } from 'shared/helpers/timeHelper';
import { t } from '../../i18n';
import type { NotebookNote } from './api';
import type { CalendarEntry } from './calendarEntry';
import { DoneOverlay } from './DoneMark';
import EntryPreview from './EntryPreview';
import { entryStart, entryTime } from './notebookCalendar';

// Nội dung xuống dòng thay vì cắt "…".
export const WRAPPING_TEXT = 'min-w-0 whitespace-normal break-words [overflow-wrap:anywhere]';

// Một dòng, hết chỗ thì cắt "…" — ô lịch Tháng cao cố định, chữ xuống dòng sẽ bị cắt ngang nửa chừng.
const TRUNCATED_TEXT = 'min-w-0 truncate';

// Thẻ hẹp hơn mức này thì một dòng không đủ hai từ, chữ sẽ rớt từng từ: thẻ chỉ còn màu và giờ,
// đủ chữ ở thẻ xem nhanh. Rộng hơn thì giờ (in đậm) đứng đầu và nội dung xuống dòng theo từ.
const TEXT_MIN_WIDTH_PX = 56;

function useIsWideEnough(ref: React.RefObject<HTMLElement | null>): boolean {
    const [isWide, setIsWide] = useState(true);

    useLayoutEffect(() => {
        const element = ref.current;
        if (!element) return undefined;
        const measure = () => setIsWide(element.offsetWidth >= TEXT_MIN_WIDTH_PX);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);

        return () => observer.disconnect();
    }, [ref]);

    return isWide;
}

// Logo nền tảng là huy hiệu: chấm tròn trắng có bóng gắn ở góc trên phải thẻ, như huy hiệu thông báo.
// Huy hiệu luôn lồi ra ngoài góc thẻ (cột lưới giờ chừa sẵn lề phải cho nó). Chỉ dòng chữ đầu chừa chỗ
// cho huy hiệu (khoảng đệm nổi bên phải), các dòng sau dùng hết bề ngang.
const BADGE_PX = 18;
const BADGE_LOGO_PX = 12;

function PlatformBadge({ inbox, raised }: { inbox: NonNullable<NonNullable<NotebookNote['source']>['inbox']>; raised: boolean }) {
    return (
        <span
            aria-hidden
            className={`pointer-events-none absolute z-[1] grid place-content-center rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.2)] -end-1 ${raised ? '-top-1.5' : 'top-0'}`}
            style={{ width: BADGE_PX, height: BADGE_PX }}
        >
            <span className="flex" style={{ width: BADGE_LOGO_PX, height: BADGE_LOGO_PX }}>
                <ChannelIcon inbox={inbox} className="size-full" />
            </span>
        </span>
    );
}

// Sự kiện mình chưa trả lời: nền trống viền nét đứt; đã từ chối: mờ và gạch ngang, như lịch quen dùng.
function chipPaint(entry: CalendarEntry): { className: string; style?: CSSProperties } {
    const response = entry.kind === 'event' ? entry.event.self_response : null;
    const background = entry.tone.chip.style?.backgroundColor;

    if (response === 'needsAction') {
        return {
            className: 'border border-dashed bg-n-surface-panel text-n-slate-12',
            style: { borderColor: background ?? undefined },
        };
    }

    return {
        className: `${entry.tone.chip.className} ${response === 'declined' ? 'line-through opacity-60' : ''}`,
        style: entry.tone.chip.style,
    };
}

// Một mục trên lịch: thẻ màu đặc (ghi chú theo kênh, sự kiện theo lịch), ghi chú lưu từ tin có huy hiệu logo
// nền tảng ở góc; bấm vào là hiện thẻ xem nhanh.
// Thường (ô Tháng, hàng cả ngày): giờ in đậm + nội dung, xuống dòng theo từ.
// `filled` (khối lưới giờ Tuần/Ngày): giờ in đậm dòng trên, nội dung lớn hơn dòng dưới.
export default function EntryChip({ entry, filled = false, truncate = false }: { entry: CalendarEntry; filled?: boolean; truncate?: boolean }) {
    const time = entryTime(entry);
    const inbox = entry.kind === 'note' ? (entry.note.source?.inbox ?? null) : null;
    const pinned = entry.kind === 'note' && Boolean(entry.note.pinned_at);
    const chipRef = useRef<HTMLButtonElement>(null);
    const isWide = useIsWideEnough(chipRef);
    const startClock = entry.due_at && !entry.all_day ? formatInLocale(entryStart(entry), 'h:mm a') : null;
    const badgeRoom = inbox ? <span aria-hidden className="float-right ms-1 h-3 w-3" /> : null;
    const pin = !inbox && pinned ? <Icon icon="i-lucide-pin" className="me-1 inline-block size-3 align-[-2px]" /> : null;
    const title = entry.title || t('CALENDARS.UNTITLED');
    const paint = chipPaint(entry);

    const body = !isWide ? (
        // Thẻ quá hẹp: chỉ giữ giờ (khối có huy hiệu thì giờ đã có ở cột giờ bên trái).
        !inbox || !filled ? <span className="whitespace-nowrap font-bold tabular-nums">{startClock}</span> : null
    ) : filled ? (
        <span className="block min-w-0">
            {badgeRoom}
            {time ? <span className="block font-bold tabular-nums">{time}</span> : null}
            <span className={`block ${WRAPPING_TEXT} text-[0.8125rem] font-semibold leading-[1.125rem]`}>
                {pin}
                {title}
            </span>
        </span>
    ) : (
        <span className={`block ${truncate ? TRUNCATED_TEXT : `min-w-0 ${WRAPPING_TEXT}`}`}>
            {badgeRoom}
            {pin}
            {time ? <span className="me-1 font-bold tabular-nums">{startClock}</span> : null}
            <span className="font-semibold">{title}</span>
        </span>
    );

    return (
        <EntryPreview entry={entry} className={filled ? 'flex min-w-0 flex-1' : 'flex min-w-0'}>
            <span className={`relative flex w-full min-w-0 ${!filled && inbox ? 'pt-1.5' : ''}`}>
                <button
                    ref={chipRef}
                    type="button"
                    aria-label={title}
                    className={[
                        'relative flex w-full min-w-0 overflow-hidden rounded-lg px-2 text-start text-xs leading-4 transition-[filter] hover:brightness-110',
                        filled ? 'flex-1 flex-col py-1' : 'min-h-[1.625rem] flex-none items-center py-1',
                        paint.className,
                    ].join(' ')}
                    style={paint.style}
                >
                    {body}
                    {entry.done ? <DoneOverlay /> : null}
                </button>
                {/* Thẻ một dòng có khoảng đệm phía trên cho huy hiệu; khối lưới giờ thì huy hiệu nhô lên trên mép khối. */}
                {inbox ? <PlatformBadge inbox={inbox} raised={filled} /> : null}
            </span>
        </EntryPreview>
    );
}
