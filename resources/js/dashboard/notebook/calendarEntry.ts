import type { CSSProperties } from 'react';
import { isSameDay, subMinutes } from 'date-fns';

import type { NotebookNote } from './api';
import type { CalendarEvent, ConnectedCalendar } from './calendarAccountsApi';
import { noteTone } from './noteTone';

// Màu một mục trên lịch: ghi chú dùng class của bảng tông; sự kiện lịch ngoài mang mã màu riêng nên dùng style.
export interface EntryPaint {
    className: string;
    style?: CSSProperties;
}

export interface EntryTone {
    // Nền đặc của thẻ kèm màu chữ đọc được trên nền đó.
    chip: EntryPaint;
    // Chấm màu ở lịch điện thoại, danh sách, Gantt.
    dot: EntryPaint;
}

interface EntryBase {
    key: string;
    title: string;
    // Cùng nghĩa với ghi chú: có `starts_at` là một khoảng kết thúc ở `due_at`, không có thì `due_at` là một mốc.
    starts_at: string | null;
    due_at: string | null;
    all_day: boolean;
    done: boolean;
    tone: EntryTone;
}

/** Một mục trên trang Lịch: ghi chú của Yona hoặc sự kiện của một lịch đã nối. Mọi kiểu xem chỉ làm việc với kiểu này. */
export type CalendarEntry = EntryBase & ({ kind: 'note'; note: NotebookNote } | { kind: 'event'; event: CalendarEvent; calendar: ConnectedCalendar });

export function noteEntry(note: NotebookNote): CalendarEntry {
    const tone = noteTone(note);

    return {
        kind: 'note',
        key: `note:${note.id}`,
        title: note.content,
        starts_at: note.starts_at,
        due_at: note.due_at,
        all_day: note.all_day,
        done: Boolean(note.completed_at),
        tone: { chip: { className: tone.chip }, dot: { className: tone.dot } },
        note,
    };
}

const DARK_TEXT = 'rgb(var(--slate-12))';
const LIGHT_TEXT_LUMINANCE_LIMIT = 0.55;

// Sự kiện chưa có màu riêng (và lịch nối cũng chỉ có đúng 1 màu cho mọi sự kiện): xoay vòng theo
// từng sự kiện trong 8 tông tươi, cùng bảng màu với ghi chú, để lịch không bị dồn về 1 màu.
const EVENT_AUTO_TONES: ReadonlyArray<{ background: string; text: string }> = [
    { background: 'rgb(var(--blue-9))', text: 'white' },
    { background: 'rgb(var(--orange-9))', text: 'white' },
    { background: 'rgb(var(--teal-9))', text: 'white' },
    { background: 'rgb(var(--pink-9))', text: 'white' },
    { background: 'rgb(var(--green-9))', text: 'white' },
    { background: 'rgb(var(--amber-9))', text: DARK_TEXT },
    { background: 'rgb(var(--cyan-9))', text: 'white' },
    { background: 'rgb(var(--ruby-9))', text: 'white' },
];

// Màu lịch ngoài thường là tông pastel: nền sáng thì chữ tối, nền đậm thì chữ trắng.
function textOn(hex: string): string {
    const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!match) return 'white';
    const [red, green, blue] = match.slice(1).map(channel => parseInt(channel, 16) / 255);
    const luminance = 0.299 * red + 0.587 * green + 0.114 * blue;

    return luminance > LIGHT_TEXT_LUMINANCE_LIMIT ? DARK_TEXT : 'white';
}

export function calendarTone(eventId: number, color: string | null): EntryTone {
    const { background, text } = color ? { background: color, text: textOn(color) } : EVENT_AUTO_TONES[eventId % EVENT_AUTO_TONES.length];

    return {
        chip: { className: '', style: { backgroundColor: background, color: text } },
        dot: { className: '', style: { backgroundColor: background } },
    };
}

// Sự kiện cả ngày kết thúc lúc nửa đêm hôm sau (mốc không tính): lùi một phút để nằm trọn trong ngày cuối.
export function eventEntry(event: CalendarEvent, calendar: ConnectedCalendar): CalendarEntry {
    const start = new Date(event.starts_at);
    const end = event.all_day ? subMinutes(new Date(event.ends_at), 1) : new Date(event.ends_at);
    const isPoint = event.all_day && isSameDay(start, end);

    return {
        kind: 'event',
        key: `event:${event.id}`,
        title: event.title,
        starts_at: isPoint ? null : start.toISOString(),
        due_at: end.toISOString(),
        all_day: event.all_day,
        done: Boolean(event.completed_at),
        tone: calendarTone(event.id, event.color),
        event,
        calendar,
    };
}

// Dòng đầu của tiêu đề: chỗ chật (Gantt) chỉ hiện dòng này, đủ chữ nằm ở thẻ xem nhanh.
export const entryHeadline = (entry: Pick<CalendarEntry, 'title'>) => entry.title.trim().split('\n')[0] ?? '';
