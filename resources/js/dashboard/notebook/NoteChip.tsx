import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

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
function useTitleFits(filled: boolean, hasMarker: boolean): {
    chipRef: React.RefObject<HTMLButtonElement | null>;
    measureRef: React.RefObject<HTMLSpanElement | null>;
    timeMeasureRef: React.RefObject<HTMLSpanElement | null>;
    fit: ChipFit;
} {
    const chipRef = useRef<HTMLButtonElement>(null);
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
    }, [filled, hasMarker]);

    return { chipRef, measureRef, timeMeasureRef, fit };
}

// Logo nền tảng và thẻ là hai phần tử riêng, như thẻ chỉ số bên admin: logo là một ô tròn có nền và viền
// riêng ở mép trái (khối lưới giờ: góc trên trái); thẻ khoét một khấc tròn lớn hơn ô đó, chừa khe hở quanh logo.
const LOGO_TILE_PX = 24;
const NOTCH_GAP_PX = 2;
const NOTCH_RADIUS_PX = LOGO_TILE_PX / 2 + NOTCH_GAP_PX;

function notchMask(filled: boolean): CSSProperties {
    const center = `${LOGO_TILE_PX / 2}px ${filled ? `${LOGO_TILE_PX / 2}px` : '50%'}`;
    const mask = `radial-gradient(circle ${NOTCH_RADIUS_PX}px at ${center}, transparent ${NOTCH_RADIUS_PX - 0.5}px, #000 ${NOTCH_RADIUS_PX}px)`;

    return { maskImage: mask, WebkitMaskImage: mask };
}

function LogoTile({ inbox, filled }: { inbox: NonNullable<NonNullable<NotebookNote['source']>['inbox']>; filled: boolean }) {
    return (
        <span
            className={`pointer-events-none absolute start-0 z-10 grid place-content-center rounded-full bg-n-surface-panel shadow-sm ring-1 ring-n-weak ${filled ? 'top-0' : 'top-1/2 -translate-y-1/2'}`}
            style={{ width: LOGO_TILE_PX, height: LOGO_TILE_PX }}
        >
            <ChannelIcon inbox={inbox} className="size-3.5" />
        </span>
    );
}

// Một ghi chú trên lịch: thẻ màu đặc theo kênh, logo nền tảng trong khấc, bấm vào là hiện thẻ xem nhanh.
// Thường (ô Tháng, hàng cả ngày): nội dung + giờ trên một dòng, theo dạng đầu tiên vừa trọn.
// `filled` (khối trong lưới giờ Tuần/Ngày): giờ dòng trên, nội dung dòng dưới; hẹp thì chỉ còn logo hoặc giờ.
export default function NoteChip({ note, filled = false }: { note: NotebookNote; filled?: boolean }) {
    const time = noteTime(note);
    const done = Boolean(note.completed_at);
    const tone = noteTone(note);
    const inbox = note.source?.inbox ?? null;
    const pinIcon = !inbox && note.pinned_at ? <Icon icon="i-lucide-pin" className="size-3 shrink-0" /> : null;
    const { chipRef, measureRef, timeMeasureRef, fit } = useTitleFits(filled, Boolean(pinIcon));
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
            <span className="relative flex w-full min-w-0">
                {inbox ? <LogoTile inbox={inbox} filled={filled} /> : null}
                <button
                    ref={chipRef}
                    type="button"
                    aria-label={note.content}
                    className={[
                        'group/chip relative isolate flex w-full min-w-0 overflow-hidden rounded-md pe-1.5 text-start text-xs font-semibold leading-4',
                        inbox ? 'ps-[1.875rem]' : 'ps-1.5',
                        filled ? 'flex-1 flex-col gap-0.5 py-1' : 'h-6 flex-none items-center gap-1.5',
                        tone.text,
                        done ? 'opacity-60' : '',
                    ].join(' ')}
                >
                    <span
                        aria-hidden
                        className={`absolute inset-0 -z-10 rounded-md transition-[filter] group-hover/chip:brightness-110 ${tone.dot}`}
                        style={inbox ? notchMask(filled) : undefined}
                    />
                    {body}
                </button>
            </span>
        </NotePreview>
    );
}
