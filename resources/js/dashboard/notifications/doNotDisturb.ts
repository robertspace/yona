import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePage } from '@inertiajs/react';

import { putJson } from 'dashboard/helper/apiClient';
import { settingsHomeUrl } from 'dashboard/settings/shell/settingsPages';
import type { UISettings } from 'dashboard/composables/useUISettings';
import type { SharedPageProps } from '../../types';

// `users.ui_settings.do_not_disturb` — máy chủ kiểm và chặn thông báo đẩy/email ở App\Support\Notifications\DoNotDisturb.
export const DO_NOT_DISTURB_UI_SETTINGS_KEY = 'do_not_disturb';

const CLOCK_REFRESH_MS = 30_000;
const MORNING_HOUR = 8;

export interface QuietHours {
    enabled: boolean;
    start: string;
    end: string;
    time_zone: string;
}

export interface DoNotDisturbSettings {
    paused_until: string | null;
    quiet_hours: QuietHours | null;
}

export type DoNotDisturbState =
    | { kind: 'off' }
    | { kind: 'paused'; until: Date }
    | { kind: 'quiet_hours'; until: string };

export const DEFAULT_QUIET_HOURS: Omit<QuietHours, 'time_zone'> = { enabled: false, start: '22:00', end: '07:00' };

export function browserTimeZone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function doNotDisturbOf(uiSettings: UISettings | null | undefined): DoNotDisturbSettings {
    const stored = (uiSettings?.[DO_NOT_DISTURB_UI_SETTINGS_KEY] ?? {}) as Partial<DoNotDisturbSettings>;

    return {
        paused_until: typeof stored.paused_until === 'string' ? stored.paused_until : null,
        quiet_hours: stored.quiet_hours ?? null,
    };
}

// Cùng luật với máy chủ: tạm dừng thắng giờ yên lặng; khung qua nửa đêm là hai đoạn.
export function doNotDisturbStateAt(settings: DoNotDisturbSettings, now: Date): DoNotDisturbState {
    if (settings.paused_until && now < new Date(settings.paused_until)) {
        return { kind: 'paused', until: new Date(settings.paused_until) };
    }

    const quietHours = settings.quiet_hours;
    if (!quietHours?.enabled) return { kind: 'off' };

    const clock = clockIn(now, quietHours.time_zone);
    const inside =
        quietHours.start < quietHours.end
            ? clock >= quietHours.start && clock < quietHours.end
            : clock >= quietHours.start || clock < quietHours.end;

    return inside ? { kind: 'quiet_hours', until: quietHours.end } : { kind: 'off' };
}

function clockIn(moment: Date, timeZone: string): string {
    return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(moment);
}

export function minutesFromNow(minutes: number): Date {
    return new Date(Date.now() + minutes * 60_000);
}

export function nextMorning(): Date {
    const morning = new Date();
    if (morning.getHours() >= MORNING_HOUR) morning.setDate(morning.getDate() + 1);
    morning.setHours(MORNING_HOUR, 0, 0, 0);
    return morning;
}

// Cài đặt mở dạng lớp phủ (không theo neo #): tham số này bảo thẻ giờ yên lặng tự cuộn tới, kể cả khi mở thẳng link.
const QUIET_HOURS_FOCUS_QUERY = 'focus=quiet-hours';

export function quietHoursSettingsUrl(accountId: number): string {
    return `${settingsHomeUrl(accountId)}?${QUIET_HOURS_FOCUS_QUERY}`;
}

export function isQuietHoursFocused(pageUrl: string): boolean {
    return pageUrl.includes(QUIET_HOURS_FOCUS_QUERY);
}

// Một bản dùng chung cho chuông, cài đặt và âm báo: đổi ở đâu thì chỗ khác thấy ngay, không chờ tải lại trang.
let sharedSettings: DoNotDisturbSettings = { paused_until: null, quiet_hours: null };
let sharedOwnerId: number | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

// Server gộp ui_settings theo khoá cấp một, nên luôn gửi trọn khoá này.
function save(next: DoNotDisturbSettings) {
    sharedSettings = next;
    listeners.forEach(listener => listener());
    void putJson('/api/v1/profile', { ui_settings: { [DO_NOT_DISTURB_UI_SETTINGS_KEY]: next } });
}

export function useDoNotDisturb() {
    const { auth } = usePage<SharedPageProps>().props;
    const ownerId = auth.user?.id ?? null;
    if (sharedOwnerId !== ownerId) {
        sharedOwnerId = ownerId;
        sharedSettings = doNotDisturbOf(auth.user?.ui_settings);
    }
    const settings = useSyncExternalStore(subscribe, () => sharedSettings);
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), CLOCK_REFRESH_MS);
        return () => window.clearInterval(timer);
    }, []);

    return {
        settings,
        state: doNotDisturbStateAt(settings, now),
        pauseUntil: (until: Date) => save({ ...settings, paused_until: until.toISOString() }),
        resume: () => save({ ...settings, paused_until: null }),
        setQuietHours: (quietHours: QuietHours) => save({ ...settings, quiet_hours: quietHours }),
    };
}
