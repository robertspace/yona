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

// Logo nền tảng nằm trên ô trắng nhỏ để không chìm vào nền màu của thẻ.
const MARKER_WIDTH_PX = 14;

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

// Một ghi chú trên lịch: thẻ màu đặc theo kênh, bấm vào là hiện thẻ xem nhanh.
// Thường (ô Tháng, hàng cả ngày): kênh + nội dung + giờ trên một dòng, dài thì xuống dòng.
// `filled` (khối trong lưới giờ Tuần/Ngày): giờ dòng trên, nội dung dòng dưới.
export default function NoteChip({ note, filled = false }: { note: NotebookNote; filled?: boolean }) {
    const time = noteTime(note);
    const done = Boolean(note.completed_at);
    const hasMarker = Boolean(note.source?.inbox || note.pinned_at);
    const { chipRef, measureRef, timeMeasureRef, fit } = useTitleFits(filled, hasMarker);
    const marker = note.source?.inbox ? (
        <span className="grid size-3.5 shrink-0 place-content-center rounded-sm bg-white text-n-slate-11">
            <ChannelIcon inbox={note.source.inbox} className="size-3" />
        </span>
    ) : note.pinned_at ? (
        <Icon icon="i-lucide-pin" className="size-3 shrink-0" />
    ) : null;
    const startClock = note.due_at && !note.all_day ? formatInLocale(noteStart(note), 'h:mm a') : null;
    const doneText = done ? 'line-through' : '';

    const body = filled ? (
        fit === 'full' ? (
            <>
                <span className="flex min-w-0 flex-wrap items-center gap-x-1 font-normal tabular-nums opacity-90">
                    {marker}
                    {time ? <span className="whitespace-nowrap">{time}</span> : null}
                </span>
                <span className={`${WRAPPING_TEXT} ${doneText}`}>{note.content}</span>
            </>
        ) : (
            <span className="whitespace-nowrap font-normal tabular-nums">{startClock ?? marker}</span>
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
            {marker}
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
                className={[
                    'relative flex w-full min-w-0 overflow-hidden rounded-md px-1.5 text-start text-xs font-semibold leading-4 transition-[filter] hover:brightness-110',
                    filled ? 'flex-1 flex-col gap-0.5 py-1' : 'h-6 flex-none items-center gap-1.5',
                    noteTone(note).chip,
                    done ? 'opacity-60' : '',
                ].join(' ')}
            >
                {body}
            </button>
        </NotePreview>
    );
}
