import { useRef } from 'react';

import type { CalendarEntry } from './calendarEntry';
import EntryChip from './EntryChip';
import { useNotebookActions } from './NotePreview';
import useEntryDrag from './useEntryDrag';
import { isDraggable } from './useEntryMover';

// Thẻ trong một ô ngày (lịch Tháng, hàng cả ngày của lưới giờ): kéo sang ô khác để dời ngày, giữ nguyên giờ.
// `wrapsWeeks` = lưới nhiều hàng tuần (lịch Tháng): kéo lên/xuống một hàng là dời một tuần.
export default function DraggableDayChip({ entry, wrapsWeeks = false, truncate = false }: { entry: CalendarEntry; wrapsWeeks?: boolean; truncate?: boolean }) {
    const { moveEntry } = useNotebookActions();
    const chipRef = useRef<HTMLDivElement>(null);
    const cellSize = () => chipRef.current?.parentElement?.closest('[data-day-cell]')?.getBoundingClientRect() ?? { width: 1, height: 1 };
    const { delta, dragging, bodyHandlers } = useEntryDrag({
        enabled: isDraggable(entry),
        version: `${entry.starts_at}|${entry.due_at}`,
        resolve: (from, to) => {
            const cell = cellSize();
            const weeks = wrapsWeeks ? Math.round((to.y - from.y) / cell.height) : 0;

            return { days: Math.round((to.x - from.x) / cell.width) + weeks * 7, minutes: 0 };
        },
        onDrop: dropped => moveEntry(entry, dropped),
    });
    const cell = delta ? cellSize() : null;
    const weeks = delta && wrapsWeeks ? Math.round(delta.days / 7) : 0;

    return (
        <div
            ref={chipRef}
            className={`relative flex min-w-0 ${dragging || delta ? 'z-30 opacity-90' : ''}`}
            style={delta && cell ? { transform: `translate(${(delta.days - weeks * 7) * cell.width}px, ${weeks * cell.height}px)` } : undefined}
            {...bodyHandlers}
        >
            <EntryChip entry={entry} truncate={truncate} />
        </div>
    );
}
