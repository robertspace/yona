import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { usePage } from '@inertiajs/react';

import { putJson } from 'dashboard/helper/apiClient';
import type { UISettings } from 'dashboard/composables/useUISettings';
import type { SharedPageProps } from '../../types';

// `users.ui_settings.channel_notifications` — máy chủ kiểm và chặn thông báo theo kênh ở
// App\Support\Notifications\ChannelNotifications; ở đây đọc cùng dữ liệu cho menu kênh và âm báo trong trang.
export const CHANNEL_NOTIFICATIONS_UI_SETTINGS_KEY = 'channel_notifications';

const CLOCK_REFRESH_MS = 30_000;

export type ChannelNotificationLevel = 'all' | 'mentions' | 'none';

export interface ChannelNotificationSetting {
    level?: ChannelNotificationLevel;
    muted?: boolean;
    // null khi đang tắt tiếng = cho đến khi bật lại.
    muted_until?: string | null;
}

export type ChannelNotificationSettings = Record<string, ChannelNotificationSetting>;

export type ChannelMuteState = { kind: 'off' } | { kind: 'muted'; until: Date | null };

export function channelNotificationsOf(uiSettings: UISettings | null | undefined): ChannelNotificationSettings {
    const stored = uiSettings?.[CHANNEL_NOTIFICATIONS_UI_SETTINGS_KEY];
    return stored && typeof stored === 'object' ? (stored as ChannelNotificationSettings) : {};
}

// Cùng luật với máy chủ: tắt tiếng không kèm giờ là cho tới khi bật lại, có giờ thì qua giờ đó tự hết.
export function channelMuteStateAt(setting: ChannelNotificationSetting | undefined, now: Date): ChannelMuteState {
    if (setting?.muted !== true) return { kind: 'off' };
    if (!setting.muted_until) return { kind: 'muted', until: null };
    const until = new Date(setting.muted_until);
    return now < until ? { kind: 'muted', until } : { kind: 'off' };
}

export function channelLevelOf(setting: ChannelNotificationSetting | undefined): ChannelNotificationLevel {
    return setting?.level ?? 'all';
}

// Âm báo trong trang chỉ kêu với kênh báo mọi tin; tin nhắc tên ở kênh "chỉ khi được nhắc tên" vẫn hiện thông báo.
export function channelAllowsAlertSound(settings: ChannelNotificationSettings, inboxId: number, now: Date): boolean {
    const setting = settings[String(inboxId)];
    return channelMuteStateAt(setting, now).kind === 'off' && channelLevelOf(setting) === 'all';
}

// Một bản dùng chung cho sidebar và âm báo: đổi ở menu kênh thì âm báo theo ngay, không chờ tải lại trang.
let sharedSettings: ChannelNotificationSettings = {};
let sharedOwnerId: number | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

// Server gộp ui_settings theo khoá cấp một, nên luôn gửi trọn khoá này.
function save(next: ChannelNotificationSettings) {
    sharedSettings = next;
    listeners.forEach(listener => listener());
    void putJson('/api/v1/profile', { ui_settings: { [CHANNEL_NOTIFICATIONS_UI_SETTINGS_KEY]: next } });
}

function update(inboxId: number, change: ChannelNotificationSetting) {
    const key = String(inboxId);
    save({ ...sharedSettings, [key]: { ...sharedSettings[key], ...change } });
}

export function useChannelNotifications() {
    const { auth } = usePage<SharedPageProps>().props;
    const ownerId = auth.user?.id ?? null;
    if (sharedOwnerId !== ownerId) {
        sharedOwnerId = ownerId;
        sharedSettings = channelNotificationsOf(auth.user?.ui_settings);
    }
    const settings = useSyncExternalStore(subscribe, () => sharedSettings);
    const [now, setNow] = useState(() => new Date());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), CLOCK_REFRESH_MS);
        return () => window.clearInterval(timer);
    }, []);

    return useMemo(
        () => ({
            settings,
            now,
            muteUntil: (inboxId: number, until: Date | null) => update(inboxId, { muted: true, muted_until: until?.toISOString() ?? null }),
            unmute: (inboxId: number) => update(inboxId, { muted: false, muted_until: null }),
            setLevel: (inboxId: number, level: ChannelNotificationLevel) => update(inboxId, { level }),
        }),
        [settings, now],
    );
}
