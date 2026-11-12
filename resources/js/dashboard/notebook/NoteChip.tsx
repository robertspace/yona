import { useLayoutEffect, useRef, useState } from 'react';

import ChannelIcon from 'dashboard/components-next/icon/ChannelIcon';
import Icon from 'dashboard/components-next/icon/Icon';
import type { NotebookNote } from './api';
import NotePreview from './NotePreview';
import { cutoutNotchSize, useCutoutSurface } from 'shared/shapes/cutoutSurface';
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

// Thẻ khoét khấc góc mềm ở góc trên trái (cùng hình với thẻ chỉ số bên admin); logo nền tảng là phần tử
// riêng đứng trên nền trang trong khấc. Khấc chỉ mềm khi phần thẻ dưới khấc đủ chỗ cho hai đường bo
// (khấc + bo nối + bo góc thẻ ≤ chiều cao), nên thẻ một dòng cao 36px; khối lưới giờ thấp hơn thì không khoét.
// Góc trong của khấc là cung tròn lớn ôm logo.
const CHIP_RADIUS_PX = 8;
const NOTCH_PX = 20;
const NOTCH_CORNER_PX = 12;
const NOTCH_FILLET_PX = 4;
const MIN_CUTOUT_HEIGHT_PX = 36;
const CUTOUT = {
    radius: CHIP_RADIUS_PX,
    cutoutSize: NOTCH_PX,
    maxCutoutHeightRatio: NOTCH_PX / MIN_CUTOUT_HEIGHT_PX,
    notchCornerRadius: NOTCH_CORNER_PX,
    filletRadius: NOTCH_FILLET_PX,
};
const LOGO_PX = 14;
// Cao bằng px (không theo cỡ chữ gốc) để luôn đủ chỗ cho khấc.
const ONE_LINE_HEIGHT_PX = MIN_CUTOUT_HEIGHT_PX;

// Một ghi chú trên lịch: thẻ màu đặc theo kênh, logo nền tảng trong khấc, bấm vào là hiện thẻ xem nhanh.
// Thường (ô Tháng, hàng cả ngày): nội dung + giờ trên một dòng, theo dạng đầu tiên vừa trọn.
// `filled` (khối trong lưới giờ Tuần/Ngày): giờ dòng trên, nội dung dòng dưới; hẹp thì chỉ còn logo hoặc giờ.
export default function NoteChip({ note, filled = false }: { note: NotebookNote; filled?: boolean }) {
    const time = noteTime(note);
    const done = Boolean(note.completed_at);
    const tone = noteTone(note);
    const inbox = note.source?.inbox ?? null;
    const pinIcon = !inbox && note.pinned_at ? <Icon icon="i-lucide-pin" className="size-3 shrink-0" /> : null;
    const chipRef = useRef<HTMLButtonElement>(null);
    const surface = useCutoutSurface<HTMLButtonElement>('top-left', CUTOUT, chipRef);
    const notch = cutoutNotchSize(surface.bounds.width, surface.bounds.height, CUTOUT);
    const hasCutout = Boolean(inbox) && surface.bounds.height >= MIN_CUTOUT_HEIGHT_PX;
    // Logo nằm trong vùng khấc, lệch về phía tâm cung tròn để không chạm vào thẻ.
    const logoOffset = Math.max(1, (notch - LOGO_PX) / 2 - 1);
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
            <button
                ref={chipRef}
                type="button"
                aria-label={note.content}
                style={filled ? undefined : { height: ONE_LINE_HEIGHT_PX }}
                className={[
                    'group/chip relative isolate flex w-full min-w-0 overflow-hidden pe-2 text-start text-xs font-semibold leading-4',
                    inbox ? 'ps-6' : 'ps-2',
                    filled ? 'flex-1 flex-col gap-0.5 py-1' : 'flex-none items-center gap-1.5',
                    tone.text,
                    done ? 'opacity-60' : '',
                ].join(' ')}
            >
                {hasCutout ? surface.geometry : null}
                <span
                    aria-hidden
                    className={`absolute inset-0 -z-10 rounded-lg transition-[filter] group-hover/chip:brightness-110 ${tone.dot}`}
                    style={hasCutout ? surface.surfaceStyle : undefined}
                />
                {inbox ? (
                    <span
                        aria-hidden
                        className={`absolute flex ${hasCutout ? '' : 'rounded-sm bg-white p-px'}`}
                        style={
                            hasCutout
                                ? { width: LOGO_PX, height: LOGO_PX, top: logoOffset, left: logoOffset }
                                : { width: LOGO_PX, height: LOGO_PX, top: 5, left: 5 }
                        }
                    >
                        <ChannelIcon inbox={inbox} className="size-full" />
                    </span>
                ) : null}
                {body}
            </button>
        </NotePreview>
    );
}
