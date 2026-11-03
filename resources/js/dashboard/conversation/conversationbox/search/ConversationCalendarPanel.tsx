import { useEffect, useMemo, useState } from 'react';

import Button from 'dashboard/components-next/button/Button';
import { getLocale, t } from '../../../../i18n';
import { fetchConversationCalendar } from '../../api';
import type { ConversationCalendarDay } from '../../api';
import {
    browserTimeZone,
    formatDay,
    formatMonth,
    heatLevel,
    monthCells,
    monthOf,
    shiftMonth,
    summarizeCalendar,
    todayKey,
    weekdayLabels,
} from './conversationCalendar';
import type { HeatLevel, MonthKey } from './conversationCalendar';

const k = (key: string, params?: Record<string, string | number>) => t(`CONVERSATION.CALENDAR.${key}`, params);

const HEAT_CLASSES: Record<HeatLevel, string> = {
    0: 'text-n-slate-9',
    1: 'bg-n-blue-3 text-n-slate-12 hover:bg-n-blue-4',
    2: 'bg-n-blue-5 text-n-slate-12 hover:bg-n-blue-6',
    3: 'bg-n-blue-7 text-n-slate-12 hover:bg-n-blue-8',
    4: 'bg-n-brand text-white hover:brightness-110',
};

type CalendarState = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; days: ConversationCalendarDay[] };

interface ConversationCalendarPanelProps {
    accountId: number;
    conversationId: number;
    onPickMessage: (messageId: number) => void;
}

// Lịch trò chuyện: tháng hiện ô theo ngày, ngày có tin tô đậm theo số tin; bấm ngày là
// nhảy tới tin đầu tiên của ngày đó. Dưới lịch là tóm tắt cả hội thoại.
export default function ConversationCalendarPanel({ accountId, conversationId, onPickMessage }: ConversationCalendarPanelProps) {
    const locale = getLocale().replace('_', '-');
    const [state, setState] = useState<CalendarState>({ status: 'loading' });
    const [month, setMonth] = useState<MonthKey>(() => monthOf(todayKey()));
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let isCurrent = true;
        setState({ status: 'loading' });
        fetchConversationCalendar(accountId, conversationId, browserTimeZone())
            .then(days => {
                if (!isCurrent) return;
                setState({ status: 'ready', days });
                if (days.length) setMonth(monthOf(days[days.length - 1].date));
            })
            .catch(() => isCurrent && setState({ status: 'failed' }));

        return () => {
            isCurrent = false;
        };
    }, [accountId, conversationId, attempt]);

    const days = state.status === 'ready' ? state.days : [];
    const dayByKey = useMemo(() => new Map(days.map(day => [day.date, day])), [days]);
    const busiestDayCount = useMemo(() => Math.max(0, ...days.map(day => day.count)), [days]);
    const summary = useMemo(() => summarizeCalendar(days), [days]);
    const weekdays = useMemo(() => weekdayLabels(locale), [locale]);
    const today = todayKey();
    const earliestMonth = summary ? monthOf(summary.firstDay.date) : month;
    const latestMonth = monthOf(today);

    if (state.status === 'failed') {
        return (
            <div className="flex flex-col items-center gap-2 p-4 text-sm text-n-slate-11">
                <span>{k('ERROR')}</span>
                <Button sm slate faded label={k('RETRY')} onClick={() => setAttempt(current => current + 1)} />
            </div>
        );
    }

    return (
        <div data-testid="conversation-calendar" className="flex flex-col gap-3 p-3">
            <div className="flex items-center justify-between gap-2">
                <Button
                    ghost
                    slate
                    sm
                    icon="i-lucide-chevron-left"
                    title={k('PREVIOUS_MONTH')}
                    className="max-md:!size-11"
                    disabled={month <= earliestMonth}
                    onClick={() => setMonth(current => shiftMonth(current, -1))}
                />
                <span aria-live="polite" className="inline-block text-sm font-medium text-n-slate-12 first-letter:uppercase">
                    {formatMonth(month, locale)}
                </span>
                <Button
                    ghost
                    slate
                    sm
                    icon="i-lucide-chevron-right"
                    title={k('NEXT_MONTH')}
                    className="max-md:!size-11"
                    disabled={month >= latestMonth}
                    onClick={() => setMonth(current => shiftMonth(current, 1))}
                />
            </div>

            <div role="grid" aria-label={formatMonth(month, locale)} aria-busy={state.status === 'loading'} className="grid grid-cols-7 gap-1">
                {weekdays.map(label => (
                    <span key={label} role="columnheader" className="grid h-6 place-content-center text-xs text-n-slate-10">
                        {label}
                    </span>
                ))}
                {monthCells(month).map((dayKey, index) => {
                    if (!dayKey) return <span key={`blank-${index}`} aria-hidden="true" />;

                    const day = dayByKey.get(dayKey);
                    const level = heatLevel(day?.count ?? 0, busiestDayCount);
                    const label = day ? k('DAY_MESSAGES', { date: formatDay(dayKey, locale), count: day.count }) : formatDay(dayKey, locale);

                    return (
                        <button
                            key={dayKey}
                            type="button"
                            role="gridcell"
                            disabled={!day}
                            title={label}
                            aria-label={label}
                            aria-current={dayKey === today ? 'date' : undefined}
                            className={`grid aspect-square min-h-9 place-content-center rounded-lg text-sm tabular-nums transition-colors disabled:cursor-default ${HEAT_CLASSES[level]} ${
                                dayKey === today ? 'ring-1 ring-inset ring-n-brand font-semibold' : ''
                            }`}
                            onClick={() => day && onPickMessage(day.first_message_id)}
                        >
                            {Number(dayKey.slice(8))}
                        </button>
                    );
                })}
            </div>

            <div className="flex items-center justify-end gap-1 text-xs text-n-slate-10" aria-hidden="true">
                <span>{k('LESS')}</span>
                {([1, 2, 3, 4] as const).map(level => (
                    <span key={level} className={`size-3 rounded-sm ${HEAT_CLASSES[level]}`} />
                ))}
                <span>{k('MORE')}</span>
            </div>

            <div className="border-t border-n-weak pt-3 text-sm text-n-slate-11">
                {state.status === 'loading' ? (
                    <span>{k('LOADING')}</span>
                ) : summary ? (
                    <div className="flex flex-col gap-1">
                        <button
                            type="button"
                            className="self-start inline-flex items-center min-h-8 -my-1.5 p-0 text-start text-n-blue-11 hover:underline"
                            onClick={() => onPickMessage(summary.firstDay.first_message_id)}
                        >
                            {k('SINCE', { date: formatDay(summary.firstDay.date, locale) })}
                        </button>
                        <span className="tabular-nums">
                            {k('TOTALS', {
                                messages: summary.totalMessages.toLocaleString(locale),
                                days: summary.activeDays.toLocaleString(locale),
                            })}
                        </span>
                        {summary.longestStreak > 1 ? (
                            <span className="tabular-nums">{k('LONGEST_STREAK', { count: summary.longestStreak })}</span>
                        ) : null}
                    </div>
                ) : (
                    <span>{k('EMPTY')}</span>
                )}
            </div>
        </div>
    );
}
