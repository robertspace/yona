import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from '@inertiajs/react';

import FilterChip from 'dashboard/conversation/chatlist/FilterChip';
import { settingsHomeUrl } from 'dashboard/settings/shell/settingsPages';
import { getLocale, t } from '../../../i18n';
import { minutesFromNow, nextMorning, requestQuietHoursReveal, useDoNotDisturb, type DoNotDisturbState } from '../doNotDisturb';

const PAUSE_CHOICES = [
    { labelKey: 'INBOX.DO_NOT_DISTURB.FOR_30_MINUTES', until: () => minutesFromNow(30) },
    { labelKey: 'INBOX.DO_NOT_DISTURB.FOR_1_HOUR', until: () => minutesFromNow(60) },
    { labelKey: 'INBOX.DO_NOT_DISTURB.FOR_2_HOURS', until: () => minutesFromNow(120) },
    { labelKey: 'INBOX.DO_NOT_DISTURB.UNTIL_MORNING', until: nextMorning },
] as const;

function clockOf(moment: Date): string {
    return moment.toLocaleTimeString(getLocale().replace('_', '-'), { hour: '2-digit', minute: '2-digit' });
}

export function doNotDisturbSummary(state: DoNotDisturbState): string {
    if (state.kind === 'quiet_hours') return t('INBOX.DO_NOT_DISTURB.QUIET_HOURS_UNTIL', { time: state.until });
    if (state.kind !== 'paused') return '';

    const isToday = state.until.toDateString() === new Date().toDateString();
    return t(isToday ? 'INBOX.DO_NOT_DISTURB.PAUSED_UNTIL' : 'INBOX.DO_NOT_DISTURB.PAUSED_UNTIL_TOMORROW', {
        time: clockOf(state.until),
    });
}

// Dải "đang tạm dừng tới …" dùng chung cho chuông và Cài đặt; tạm dừng thì bật lại được ngay, giờ yên lặng thì tuỳ chỗ đặt.
export function DoNotDisturbStatus({ className = '', quietHoursAction }: { className?: string; quietHoursAction?: ReactNode }) {
    const { state, resume } = useDoNotDisturb();
    if (state.kind === 'off') return null;

    return (
        <div
            data-test-id="do-not-disturb-status"
            className={`flex items-center gap-2 px-3 py-2 rounded-lg bg-n-amber-3 text-n-amber-11 text-sm ${className}`}
        >
            <span className="i-lucide-bell-off size-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 min-w-0">{doNotDisturbSummary(state)}</span>
            {state.kind === 'paused' ? (
                <button type="button" className="shrink-0 font-medium hover:underline underline-offset-2" onClick={resume}>
                    {t('INBOX.DO_NOT_DISTURB.RESUME')}
                </button>
            ) : (
                quietHoursAction
            )}
        </div>
    );
}

// Trong bảng chuông: đang tạm dừng thì một dải nói tới bao giờ và nút bật lại; không thì nút mở hàng chọn thời lượng.
export default function DoNotDisturbControl({ accountId, onNavigate }: { accountId: number; onNavigate: () => void }) {
    const { state, pauseUntil } = useDoNotDisturb();
    const [isChoosing, setIsChoosing] = useState(false);

    if (state.kind !== 'off') {
        return (
            <DoNotDisturbStatus
                className="mx-4 mb-2"
                quietHoursAction={
                    <Link
                        href={`${settingsHomeUrl(accountId)}?focus=quiet-hours`}
                        className="shrink-0 font-medium hover:underline underline-offset-2"
                        onClick={() => {
                            requestQuietHoursReveal();
                            onNavigate();
                        }}
                    >
                        {t('INBOX.DO_NOT_DISTURB.EDIT_QUIET_HOURS')}
                    </Link>
                }
            />
        );
    }

    return (
        <div className="flex flex-col gap-2 px-4 pb-2">
            <button
                type="button"
                aria-expanded={isChoosing}
                className="flex items-center gap-1.5 self-start text-xs text-n-slate-11 hover:text-n-slate-12"
                onClick={() => setIsChoosing(choosing => !choosing)}
            >
                <span className="i-lucide-moon size-3.5" aria-hidden="true" />
                {t('INBOX.DO_NOT_DISTURB.PAUSE')}
                <span className={`i-lucide-chevron-down size-3.5 transition-transform ${isChoosing ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {isChoosing ? (
                <div role="group" aria-label={t('INBOX.DO_NOT_DISTURB.PAUSE')} className="flex flex-wrap gap-1.5">
                    {PAUSE_CHOICES.map(choice => (
                        <FilterChip
                            key={choice.labelKey}
                            onClick={() => {
                                pauseUntil(choice.until());
                                setIsChoosing(false);
                            }}
                        >
                            {t(choice.labelKey)}
                        </FilterChip>
                    ))}
                </div>
            ) : null}
        </div>
    );
}
