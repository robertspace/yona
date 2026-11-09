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

// Một bản dùng chung cho mọi chỗ đọc: đổi ở menu thì âm báo theo ngay, không chờ tải lại trang.
// Server gộp ui_settings theo khoá cấp một, nên luôn gửi trọn khoá này.
function createSettingsStore<Setting extends { muted?: boolean }>(uiSettingsKey: string) {
    let shared: Record<string, Setting> = {};
    let sharedOwnerId: number | null = null;
    const listeners = new Set<() => void>();

    const subscribe = (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
    };

    const save = (next: Record<string, Setting>) => {
        shared = next;
        listeners.forEach(listener => listener());
        void putJson('/api/v1/profile', { ui_settings: { [uiSettingsKey]: next } });
    };

    const update = (key: string, change: Setting) => save({ ...shared, [key]: { ...shared[key], ...change } });

    return function useStore() {
        const { auth } = usePage<SharedPageProps>().props;
        const ownerId = auth.user?.id ?? null;
        if (sharedOwnerId !== ownerId) {
            sharedOwnerId = ownerId;
            const stored = auth.user?.ui_settings?.[uiSettingsKey];
            shared = stored && typeof stored === 'object' ? (stored as Record<string, Setting>) : {};
        }
        const settings = useSyncExternalStore(subscribe, () => shared);
        const [now, setNow] = useState(() => new Date());

        useEffect(() => {
            const timer = window.setInterval(() => setNow(new Date()), CLOCK_REFRESH_MS);
            return () => window.clearInterval(timer);
        }, []);

        return { settings, now, update };
    };
}

const useChannelSettingsStore = createSettingsStore<ChannelNotificationSetting>(CHANNEL_NOTIFICATIONS_UI_SETTINGS_KEY);

export function useChannelNotifications() {
    const { settings, now, update } = useChannelSettingsStore();

    return useMemo(
        () => ({
            settings,
            now,
            muteUntil: (inboxId: number, until: Date | null) => update(String(inboxId), { muted: true, muted_until: until?.toISOString() ?? null }),
            unmute: (inboxId: number) => update(String(inboxId), { muted: false, muted_until: null }),
            setLevel: (inboxId: number, level: ChannelNotificationLevel) => update(String(inboxId), { level }),
        }),
        [settings, now, update],
    );
}

export const CONVERSATION_NOTIFICATIONS_UI_SETTINGS_KEY = 'conversation_notifications';

export function conversationNotificationKey(accountId: number, displayId: number): string {
    return `${accountId}:${displayId}`;
}

const useConversationSettingsStore = createSettingsStore<ChannelNotificationSetting>(CONVERSATION_NOTIFICATIONS_UI_SETTINGS_KEY);

export function useConversationNotifications() {
    const { settings, now, update } = useConversationSettingsStore();

    return useMemo(
        () => ({
            settings,
            now,
            muteStateOf: (accountId: number, displayId: number) => channelMuteStateAt(settings[conversationNotificationKey(accountId, displayId)], now),
            muteUntil: (accountId: number, displayId: number, until: Date | null) =>
                update(conversationNotificationKey(accountId, displayId), { muted: true, muted_until: until?.toISOString() ?? null }),
            unmute: (accountId: number, displayId: number) => update(conversationNotificationKey(accountId, displayId), { muted: false, muted_until: null }),
        }),
        [settings, now, update],
    );
}
