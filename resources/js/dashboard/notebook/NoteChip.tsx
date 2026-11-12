import { useLayoutEffect, useRef, useState } from 'react';

import ChannelIcon from 'dashboard/components-next/icon/ChannelIcon';
import Icon from 'dashboard/components-next/icon/Icon';
import type { NotebookNote } from './api';
import NotePreview from './NotePreview';
import { noteStart, noteTime } from './notebookCalendar';
import { noteTone } from './noteTone';
import { formatInLocale } from 'shared/helpers/timeHelper';

// Nội dung xuống dòng thay vì cắt "…".
export const WRAPPING_TEXT = 'min-w-0 whitespace-normal break-words [overflow-wrap:anywhere]';

// Nội dung chỉ hiện khi vừa trọn trong thẻ (khối lưới giờ đủ rộng thì được xuống dòng, thẻ một dòng thì
// phải vừa một dòng). Thẻ một dòng chọn dạng đầu tiên vừa: tên + giờ, chỉ tên, chỉ giờ bắt đầu;
// đủ chữ luôn có ở thẻ xem nhanh.
type ChipFit = 'full' | 'title' | 'time';
const WRAP_ALLOWED_FROM_PX = 88;

// Biểu tượng ghim của ghi chú tự viết (không có logo nền tảng) nằm ngay trong dòng chữ.
const MARKER_WIDTH_PX = 12;

// Đo trên bản ẩn của nội dung và giờ (không phụ thuộc thẻ đang hiện dạng nào), nên đổi dạng không đo lệch.
function useTitleFits(
    chipRef: React.RefObject<HTMLButtonElement | null>,
    filled: boolean,
    hasMarker: boolean,
): {
    measureRef: React.RefObject<HTMLSpanElement | null>;
    timeMeasureRef: React.RefObject<HTMLSpanElement | null>;
    fit: ChipFit;
} {
    const measureRef = useRef<HTMLSpanElement>(null);
    const timeMeasureRef = useRef<HTMLSpanElement>(null);
    const [fit, setFit] = useState<ChipFit>('full');

    useLayoutEffect(() => {
        const chip = chipRef.current;
        if (!chip) return undefined;
        const measure = () => {
            if (filled) {
                setFit(chip.offsetWidth >= WRAP_ALLOWED_FROM_PX ? 'full' : 'time');
                return;
            }
            const styles = getComputedStyle(chip);
            const gap = parseFloat(styles.columnGap) || 0;
            const timeWidth = timeMeasureRef.current?.offsetWidth ?? 0;
            const titleWidth = measureRef.current?.offsetWidth ?? 0;
            const room = chip.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight) - (hasMarker ? MARKER_WIDTH_PX + gap : 0);
            if (titleWidth + (timeWidth > 0 ? timeWidth + gap : 0) <= room) setFit('full');
            else if (titleWidth <= room) setFit('title');
            else setFit('time');
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(chip);

        return () => observer.disconnect();
    }, [chipRef, filled, hasMarker]);

    return { measureRef, timeMeasureRef, fit };
}

// Logo nền tảng là huy hiệu: chấm tròn trắng có bóng gắn ở góc trên phải thẻ, như huy hiệu thông báo.
// Thẻ một dòng chừa lề phải và khoảng trên cho huy hiệu; khối lưới giờ đặt huy hiệu bên trong góc,
// để không đè sang cột bên cạnh.
const BADGE_PX = 18;
const BADGE_LOGO_PX = 12;
const ONE_LINE_HEIGHT_PX = 26;

function PlatformBadge({ inbox, inset }: { inbox: NonNullable<NonNullable<NotebookNote['source']>['inbox']>; inset: boolean }) {
    return (
        <span
            aria-hidden
            className={`pointer-events-none absolute z-10 grid place-content-center rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.2)] ${inset ? 'end-0.5 top-0.5' : '-end-1 top-0'}`}
            style={{ width: BADGE_PX, height: BADGE_PX }}
        >
            <span className="flex" style={{ width: BADGE_LOGO_PX, height: BADGE_LOGO_PX }}>
                <ChannelIcon inbox={inbox} className="size-full" />
            </span>
        </span>
    );
}

// Một ghi chú trên lịch: thẻ màu đặc theo kênh, huy hiệu logo nền tảng ở góc, bấm vào là hiện thẻ xem nhanh.
// Thường (ô Tháng, hàng cả ngày): nội dung + giờ trên một dòng, theo dạng đầu tiên vừa trọn.
// `filled` (khối trong lưới giờ Tuần/Ngày): giờ dòng trên, nội dung dòng dưới; hẹp thì chỉ còn giờ.
export default function NoteChip({ note, filled = false }: { note: NotebookNote; filled?: boolean }) {
    const time = noteTime(note);
    const done = Boolean(note.completed_at);
    const tone = noteTone(note);
    const inbox = note.source?.inbox ?? null;
    const pinIcon = !inbox && note.pinned_at ? <Icon icon="i-lucide-pin" className="size-3 shrink-0" /> : null;
    const chipRef = useRef<HTMLButtonElement>(null);
    const { measureRef, timeMeasureRef, fit } = useTitleFits(chipRef, filled, Boolean(pinIcon));
    const startClock = note.due_at && !note.all_day ? formatInLocale(noteStart(note), 'h:mm a') : null;
    const doneText = done ? 'line-through' : '';

    const body = filled ? (
        fit === 'full' ? (
            <>
                <span className="flex min-w-0 flex-wrap items-center gap-x-1 font-normal tabular-nums opacity-90">
                    {pinIcon}
                    {time ? <span className="whitespace-nowrap">{time}</span> : null}
                </span>
                <span className={`${WRAPPING_TEXT} ${doneText}`}>{note.content}</span>
            </>
        ) : inbox ? null : (
            // Khối hẹp: giờ đã có ở cột giờ bên trái, khối có huy hiệu thì chỉ giữ màu và huy hiệu.
            <span className="whitespace-nowrap font-normal tabular-nums">{startClock}</span>
        )
    ) : (
        <>
            {/* Bản đo bề rộng nội dung và giờ trên một dòng, không hiện ra. */}
            <span ref={measureRef} aria-hidden className="pointer-events-none invisible absolute whitespace-nowrap">
                {note.content}
            </span>
            <span ref={timeMeasureRef} aria-hidden className="pointer-events-none invisible absolute whitespace-nowrap font-normal tabular-nums">
                {time}
            </span>
            {pinIcon}
            {fit === 'time' && startClock ? <span className="whitespace-nowrap font-normal tabular-nums">{startClock}</span> : null}
            {fit !== 'time' ? <span className={`min-w-0 flex-1 whitespace-nowrap ${doneText}`}>{note.content}</span> : null}
            {fit === 'full' && time ? <span className="shrink-0 whitespace-nowrap font-normal tabular-nums opacity-90">{time}</span> : null}
        </>
    );

    return (
        <NotePreview note={note} className={filled ? 'flex min-w-0 flex-1' : 'flex min-w-0'}>
            <span className={`relative flex w-full min-w-0 ${!filled && inbox ? 'pt-1.5' : ''}`}>
                <button
                    ref={chipRef}
                    type="button"
                    aria-label={note.content}
                    style={filled ? undefined : { height: ONE_LINE_HEIGHT_PX }}
                    className={[
                        'relative flex w-full min-w-0 overflow-hidden rounded-lg ps-2 text-start text-xs font-semibold leading-4 transition-[filter] hover:brightness-110',
                        inbox ? 'pe-5' : 'pe-2',
                        filled ? 'flex-1 flex-col gap-0.5 py-1' : 'flex-none items-center gap-1.5',
                        tone.chip,
                        done ? 'opacity-60' : '',
                    ].join(' ')}
                >
                    {body}
                </button>
                {inbox ? <PlatformBadge inbox={inbox} inset={filled} /> : null}
            </span>
        </NotePreview>
    );
}
