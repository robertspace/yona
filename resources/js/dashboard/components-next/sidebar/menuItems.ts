
import { t } from '../../../i18n';
import { COMPACT_INTERFACE } from 'shared/helpers/productVisibility';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { accountScopedUrl, conversationListPageURL } from 'dashboard/helper/URLHelper';
import { useAlert } from 'dashboard/composables/useAlert';
import { markInboxesRead } from 'dashboard/notifications/markInboxesRead';
import { minutesFromNow } from 'dashboard/notifications/doNotDisturb';
import { clockOf } from 'dashboard/notifications/components/DoNotDisturbControl';
import { channelLevelOf, channelMuteStateAt } from 'dashboard/notifications/channelNotifications';
import type { ChannelMuteState, ChannelNotificationLevel, useChannelNotifications } from 'dashboard/notifications/channelNotifications';
import { inboxSupports } from 'shared/composables/useInboxCapabilities';
import { NOTEBOOK_PAGE_PATH } from 'dashboard/notebook/notebookCalendar';
import { SidebarChannelLeafContent } from './SidebarGroupLeaf';
import type { SidebarLeafAction } from './SidebarGroupLeaf';
import type { SidebarMenuItem } from './provider';
import { EMPTY_UNREAD_COUNTS } from './useConversationUnreadCounts';
import type { SidebarUnreadCounts } from './useConversationUnreadCounts';
import type { ChannelPlatform } from 'shared/constants/channelPlatform';

// Kênh rút gọn share từ SetCurrentAccount cho nhóm Kênh dưới Hộp thư.
export interface SidebarInbox {
    id: number;
    name: string;
    channel_type: string;
    // Kênh mất phiên xác thực (Zalo mất phiên…) — cảnh báo cạnh tên kênh.
    reauthorization_required?: boolean;
    platform?: ChannelPlatform | null;
    capabilities?: readonly string[];
}

// Team của user (teams/getMyTeams) cho nhóm Teams.
export interface SidebarTeam {
    id: number;
    name: string;
}

// Port từ menuItems computed trong sidebar/Sidebar.vue.
// Ẩn theo quyết định skip EE: Captain, Calls, Companies, Audit Logs,
// Custom Roles, SLA, Billing, Agent Assignment.
// Conversation Workflow HIỆN từ D6: `auto_resolve_conversations` là tính năng
// OSS và bật mặc định trong config/features.php, không phải EE như A3 giả định.
// Folders (custom view hội thoại) và Segments (custom view liên hệ) đọc store
// composables/useCustomViews (E1); nhóm "Tagged With" vẫn rỗng (route liên hệ
// theo nhãn chưa port).
// Kênh và nhãn không nằm trong menu: lọc theo kênh/nhãn ở bảng Lọc của danh sách
// hội thoại, nên Hộp thư gộp về một mục khi chỉ còn "Tất cả hội thoại".
// badgeCount team lấy từ store conversationUnreadCounts — rỗng khi account chưa
// bật cờ `conversation_unread_counts`. Trung tâm thông báo không còn là mục menu:
// mở từ chuông ở hàng đầu sidebar (NotificationBell).
// Custom view rút gọn cho hai nhóm Folders/Segments.
export interface SidebarCustomView {
    id: number;
    name: string;
}

// Yona là hộp thư cá nhân (mỗi người một hộp thư, không có thành viên): các mục chỉ
// dành cho đội ngũ doanh nghiệp bị ẩn khỏi menu và Ctrl+K. Màn và route vẫn còn.
const HIDDEN_TEAM_ITEMS = new Set([
    'Mentions',
    'Participating',
    'Unattended',
    'Teams',
    'Segments',
    'Reports',
    'Campaigns',
    'Portals',
    'Settings Agents',
    'Settings Teams',
    'Settings Templates',
    'Settings Widget Updates',
    'Settings Custom Attributes',
    'Settings Automation',
    'Settings Agent Bots',
    'Settings Macros',
    'Settings Integrations',
    'Settings Data',
    'Conversation Workflow',
    'Settings Security',
]);

function withoutTeamItems<T extends { name: string; children?: T[] }>(items: T[]): T[] {
    return items
        .filter(item => !HIDDEN_TEAM_ITEMS.has(item.name))
        .map(item => (item.children ? { ...item, children: withoutTeamItems(item.children) } : item));
}

// Điều khiển cá nhân hoá nhóm Kênh do Sidebar dựng (nút sắp xếp, khung sắp xếp).
export interface SidebarChannelControls {
    headerAction?: ReactNode;
    replacement?: ReactNode;
    notifications?: ReturnType<typeof useChannelNotifications>;
}

const MUTE_DURATIONS = [
    { key: '1h', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_FOR_1_HOUR', minutes: 60 },
    { key: '4h', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_FOR_4_HOURS', minutes: 240 },
    { key: '8h', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_FOR_8_HOURS', minutes: 480 },
    { key: 'until-unmuted', labelKey: 'SIDEBAR.CHANNEL_MENU.MUTE_UNTIL_UNMUTED', minutes: null },
] as const;

const NOTIFICATION_LEVELS: { level: ChannelNotificationLevel; icon: string; labelKey: string; needsGroups?: boolean }[] = [
    { level: 'all', icon: 'i-lucide-bell', labelKey: 'SIDEBAR.CHANNEL_MENU.LEVEL_ALL' },
    { level: 'mentions', icon: 'i-lucide-at-sign', labelKey: 'SIDEBAR.CHANNEL_MENU.LEVEL_MENTIONS', needsGroups: true },
    { level: 'none', icon: 'i-lucide-bell-off', labelKey: 'SIDEBAR.CHANNEL_MENU.LEVEL_NONE' },
];

// Kênh đang tắt tiếng hoặc không báo gì: mờ đi trên sidebar.
function isChannelSilenced(inbox: SidebarInbox, notifications: SidebarChannelControls['notifications']): boolean {
    if (!notifications) return false;
    const setting = notifications.settings[String(inbox.id)];
    return channelMuteStateAt(setting, notifications.now).kind === 'muted' || channelLevelOf(setting) === 'none';
}

export function channelMuteSummary(state: ChannelMuteState): string {
    if (state.kind === 'off') return '';
    if (state.until === null) return t('SIDEBAR.CHANNEL_MENU.MUTED');
    const isToday = state.until.toDateString() === new Date().toDateString();
    const time = isToday ? clockOf(state.until) : `${clockOf(state.until)} ${state.until.toLocaleDateString(undefined, { day: '2-digit', month: '2-digit' })}`;
    return t('SIDEBAR.CHANNEL_MENU.MUTED_UNTIL', { time });
}

// Tắt tiếng và mức thông báo của một kênh; mục "chỉ khi được nhắc tên" chỉ có ở kênh có nhóm.
function channelNotificationActions(inbox: SidebarInbox, notifications: SidebarChannelControls['notifications']): SidebarLeafAction[] {
    if (!notifications) return [];
    const setting = notifications.settings[String(inbox.id)];
    const muteState = channelMuteStateAt(setting, notifications.now);
    const level = channelLevelOf(setting);
    const muteAction: SidebarLeafAction =
        muteState.kind === 'muted'
            ? {
                  key: 'unmute',
                  icon: 'i-lucide-bell-ring',
                  label: t('SIDEBAR.CHANNEL_MENU.UNMUTE'),
                  hint: channelMuteSummary(muteState),
                  onSelect: () => notifications.unmute(inbox.id),
              }
            : {
                  key: 'mute',
                  icon: 'i-lucide-bell-off',
                  label: t('SIDEBAR.CHANNEL_MENU.MUTE'),
                  children: MUTE_DURATIONS.map(duration => ({
                      key: `mute-${duration.key}`,
                      icon: duration.minutes === null ? 'i-lucide-infinity' : 'i-lucide-clock',
                      label: t(duration.labelKey),
                      onSelect: () => notifications.muteUntil(inbox.id, duration.minutes === null ? null : minutesFromNow(duration.minutes)),
                  })),
              };

    return [
        muteAction,
        {
            key: 'notification-level',
            icon: 'i-lucide-settings-2',
            label: t('SIDEBAR.CHANNEL_MENU.NOTIFICATION_SETTINGS'),
            children: NOTIFICATION_LEVELS.filter(option => !option.needsGroups || inboxSupports(inbox, 'group_threads') || level === option.level).map(
                option => ({
                    key: `level-${option.level}`,
                    icon: option.icon,
                    label: t(option.labelKey),
                    checked: level === option.level,
                    onSelect: () => notifications.setLevel(inbox.id, option.level),
                }),
            ),
        },
    ];
}

export function buildMenuItems(
    accountId: number,
    teams: SidebarTeam[] = [],
    unreadCounts: SidebarUnreadCounts = EMPTY_UNREAD_COUNTS,
    conversationCustomViews: SidebarCustomView[] = [],
    contactCustomViews: SidebarCustomView[] = [],
    inboxes: SidebarInbox[] = [],
    channelControls: SidebarChannelControls = {},
): SidebarMenuItem[] {
    const scoped = (path: string) => accountScopedUrl(accountId, path);
    const inboxListUrl = (inboxId: number) => conversationListPageURL({ accountId, filters: { inboxIds: [inboxId], labels: [] } });

    return withoutTeamItems<SidebarMenuItem>([
        {
            name: 'Conversation',
            label: t(COMPACT_INTERFACE ? 'SIDEBAR.COMPACT_INBOX' : 'SIDEBAR.CONVERSATIONS'),
            icon: 'i-lucide-message-circle',
            collapseSingleChild: true,
            activeOn: [scoped('dashboard'), scoped('conversations')],
            children: [
                {
                    name: 'All',
                    label: t('SIDEBAR.ALL_CONVERSATIONS'),
                    icon: 'i-lucide-inbox',
                    badgeCount: unreadCounts.allCount,
                    activeOn: [scoped('conversations')],
                    to: scoped('dashboard'),
                },
                {
                    name: 'Mentions',
                    productFeature: 'conversationViews',
                    label: t('SIDEBAR.MENTIONED_CONVERSATIONS'),
                    icon: 'i-lucide-at-sign',
                    // badgeCount của gốc gắn với cờ `filtered_conversation_unread_counts`
                    // (FilteredCounter) — cờ tắt ở cả hai bên nên không có badge.
                    activeOn: [scoped('mentions/conversations')],
                    to: scoped('mentions/conversations'),
                },
                {
                    name: 'Participating',
                    productFeature: 'conversationViews',
                    label: t('SIDEBAR.PARTICIPATING_CONVERSATIONS'),
                    icon: 'i-lucide-user-round-check',
                    to: scoped('participating/conversations'),
                },
                {
                    name: 'Unattended',
                    productFeature: 'conversationViews',
                    label: t('SIDEBAR.UNATTENDED_CONVERSATIONS'),
                    icon: 'i-lucide-clock-alert',
                    to: scoped('unattended/conversations'),
                },
                {
                    name: 'Folders',
                    productFeature: 'conversationViews',
                    label: t('SIDEBAR.CUSTOM_VIEWS_FOLDER'),
                    icon: 'i-lucide-folder',
                    activeOn: [scoped('custom_view')],
                    collapsible: true,
                    showTreeLine: true,
                    children: conversationCustomViews.map(view => ({
                        name: `${view.name}-${view.id}`,
                        label: view.name,
                        to: scoped(`custom_view/${view.id}`),
                    })),
                },
                {
                    name: 'Teams',
                    productFeature: 'teams',
                    label: t('SIDEBAR.TEAMS'),
                    icon: 'i-lucide-users',
                    collapsible: true,
                    showTreeLine: true,
                    children: teams.map(team => ({
                        name: `${team.name}-${team.id}`,
                        label: team.name,
                        badgeCount: unreadCounts.teams[String(team.id)] ?? 0,
                        to: scoped(`team/${team.id}`),
                    })),
                },
                {
                    name: 'Channels',
                    label: t('SIDEBAR.CHANNELS'),
                    icon: 'i-lucide-mailbox',
                    collapsible: true,
                    showTreeLine: true,
                    headerAction: channelControls.headerAction,
                    replacement: channelControls.replacement,
                    children: inboxes.map(inbox => ({
                        name: `${inbox.name}-${inbox.id}`,
                        label: inbox.name,
                        badgeCount: unreadCounts.inboxes?.[String(inbox.id)] ?? 0,
                        to: inboxListUrl(inbox.id),
                        component: ({ label, badgeCount }: { label: string; active: boolean; badgeCount?: number }) =>
                            createElement(SidebarChannelLeafContent, {
                                label,
                                badgeCount,
                                inbox,
                                silenced: isChannelSilenced(inbox, channelControls.notifications),
                            }),
                        actions: [
                            {
                                key: 'mark-notifications-read',
                                icon: 'i-lucide-check-check',
                                label: t('SIDEBAR.CHANNEL_MENU.MARK_NOTIFICATIONS_READ'),
                                onSelect: () =>
                                    void markInboxesRead(accountId, [inbox.id])
                                        .then(() => useAlert(t('SIDEBAR.CHANNEL_MENU.MARKED_NOTIFICATIONS_READ', { name: inbox.name })))
                                        .catch(() => undefined),
                            },
                            ...channelNotificationActions(inbox, channelControls.notifications),
                        ],
                    })),
                },
            ],
        },
        {
            name: 'Contacts',
            label: t(COMPACT_INTERFACE ? 'SIDEBAR.COMPACT_CONTACTS' : 'SIDEBAR.CONTACTS'),
            collapseSingleChild: true,
            activeOn: [scoped('contacts')],
            icon: 'i-lucide-contact',
            children: [
                {
                    name: 'All Contacts',
                    label: t('SIDEBAR.ALL_CONTACTS'),
                    to: scoped('contacts'),
                },
                {
                    name: 'Active',
                    productFeature: 'contactViews',
                    label: t('SIDEBAR.ACTIVE'),
                    to: scoped('contacts/active'),
                },
                {
                    name: 'Segments',
                    productFeature: 'contactViews',
                    icon: 'i-lucide-group',
                    label: t('SIDEBAR.CUSTOM_VIEWS_SEGMENTS'),
                    activeOn: [scoped('contacts/segments')],
                    collapsible: true,
                    showTreeLine: true,
                    children: contactCustomViews.map(view => ({
                        name: `${view.name}-${view.id}`,
                        label: view.name,
                        to: scoped(`contacts/segments/${view.id}`),
                    })),
                },
                {
                    name: 'Tagged With',
                    productFeature: 'contactViews',
                    icon: 'i-lucide-tag',
                    label: t('SIDEBAR.TAGGED_WITH'),
                    collapsible: true,
                    showTreeLine: true,
                    // Route liên hệ theo nhãn chưa port (nhóm sau) — giữ rỗng.
                    children: [],
                },
            ],
        },
        {
            name: 'Notebook',
            label: t('NOTEBOOK.MENU'),
            icon: 'i-lucide-notebook-pen',
            to: scoped(NOTEBOOK_PAGE_PATH),
            activeOn: [scoped(NOTEBOOK_PAGE_PATH)],
        },
        {
            name: 'Theater',
            label: t('THEATER.MENU'),
            icon: 'i-lucide-clapperboard',
            to: scoped('theater'),
            activeOn: [scoped('theater')],
        },
        // reports.routes.js meta.permissions ['administrator', 'report_manage'] —
        // report_manage là custom role (EE) nên chỉ administrator; agent ẩn cả nhóm.
        {
            name: 'Reports',
            collapseSingleChild: true,
            activeOn: [scoped('reports')],
            permissions: ['administrator'],
            label: t('SIDEBAR.REPORTS'),
            icon: 'i-lucide-chart-spline',
            children: [
                { name: 'Report Overview', label: t('SIDEBAR.REPORTS_OVERVIEW'), to: scoped('reports/overview') },
                { name: 'Report Conversation', productFeature: 'detailedReports', label: t('SIDEBAR.REPORTS_CONVERSATION'), to: scoped('reports/conversation') },
                { name: 'Reports Agent', productFeature: 'detailedReports', label: t('SIDEBAR.REPORTS_AGENT'), to: scoped('reports/agent') },
                { name: 'Reports Label', productFeature: 'detailedReports', label: t('SIDEBAR.REPORTS_LABEL'), to: scoped('reports/label') },
                { name: 'Reports Inbox', productFeature: 'detailedReports', label: t('SIDEBAR.REPORTS_INBOX'), to: scoped('reports/inboxes') },
                { name: 'Reports Team', productFeature: 'detailedReports', label: t('SIDEBAR.REPORTS_TEAM'), to: scoped('reports/teams') },
                { name: 'Reports CSAT', productFeature: 'csat', label: t('SIDEBAR.CSAT'), to: scoped('reports/csat') },
                { name: 'Reports Bot', productFeature: 'agentBots', label: t('SIDEBAR.REPORTS_BOT'), to: scoped('reports/bot') },
            ],
        },
        // campaigns.routes.js meta.permissions ['administrator'].
        {
            name: 'Campaigns',
            productFeature: 'campaigns',
            permissions: ['administrator'],
            label: t('SIDEBAR.CAMPAIGNS'),
            icon: 'i-lucide-megaphone',
            children: [
                { name: 'Live chat', label: t('SIDEBAR.LIVE_CHAT'), to: scoped('campaigns/live_chat') },
                { name: 'SMS', label: t('SIDEBAR.SMS'), to: scoped('campaigns/sms') },
                // campaigns.routes.js: nhánh WhatsApp gắn FEATURE_FLAGS.WHATSAPP_CAMPAIGNS.
                {
                    name: 'WhatsApp',
                    label: t('SIDEBAR.WHATSAPP'),
                    to: scoped('campaigns/whatsapp'),
                    featureFlag: 'whatsapp_campaign',
                },
            ],
        },
        {
            name: 'Portals',
            productFeature: 'helpCenter',
            label: t('SIDEBAR.HELP_CENTER.TITLE'),
            icon: 'i-lucide-library-big',
            children: [
                { name: 'Articles', label: t('SIDEBAR.HELP_CENTER.ARTICLES'), to: scoped('portals/portals_articles_index') },
                { name: 'Categories', label: t('SIDEBAR.HELP_CENTER.CATEGORIES'), to: scoped('portals/portals_categories_index') },
                { name: 'Locales', label: t('SIDEBAR.HELP_CENTER.LOCALES'), to: scoped('portals/portals_locales_index') },
                { name: 'Settings', label: t('SIDEBAR.HELP_CENTER.SETTINGS'), to: scoped('portals/portals_settings_index') },
            ],
        },
        {
            name: 'Settings',
            label: t('SIDEBAR.SETTINGS'),
            icon: 'i-lucide-bolt',
            children: [
                {
                    name: 'Settings Agents',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.AGENTS'),
                    icon: 'i-lucide-square-user',
                    to: scoped('settings/agents/list'),
                },
                {
                    name: 'Settings Teams',
                    productFeature: 'teams',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.TEAMS'),
                    icon: 'i-lucide-users',
                    activeOn: [scoped('settings/teams')],
                    to: scoped('settings/teams/list'),
                },
                {
                    name: 'Settings Inboxes',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.INBOXES'),
                    icon: 'i-lucide-inbox',
                    activeOn: [scoped('settings/inboxes')],
                    to: scoped('settings/inboxes/list'),
                },
                {
                    name: 'Settings Templates',
                    productFeature: 'whatsappTemplates',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.WHATSAPP_TEMPLATES'),
                    icon: 'i-lucide-layout-template',
                    to: scoped('settings/templates'),
                },
                {
                    name: 'Settings Labels',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.LABELS'),
                    icon: 'i-lucide-tags',
                    to: scoped('settings/labels/list'),
                },
                {
                    name: 'Settings Widget Updates',
                    productFeature: 'widgetUpdates',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.WIDGET_UPDATES'),
                    icon: 'i-lucide-newspaper',
                    to: scoped('settings/widget-updates'),
                },
                {
                    name: 'Settings Payment Accounts',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.PAYMENT_ACCOUNTS'),
                    icon: 'i-lucide-landmark',
                    to: scoped('settings/payment-accounts'),
                },
                {
                    name: 'Settings Custom Stickers',
                    label: t('STICKER_LIBRARY.MENU'),
                    icon: 'i-lucide-sticker',
                    to: scoped('settings/custom-stickers'),
                },
                {
                    name: 'Settings Custom Attributes',
                    productFeature: 'customAttributes',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.CUSTOM_ATTRIBUTES'),
                    icon: 'i-lucide-code',
                    to: scoped('settings/custom-attributes/list'),
                },
                {
                    name: 'Settings Automation',
                    productFeature: 'automations',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.AUTOMATION'),
                    icon: 'i-lucide-repeat',
                    to: scoped('settings/automation/list'),
                },
                {
                    name: 'Settings Agent Bots',
                    productFeature: 'agentBots',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.AGENT_BOTS'),
                    icon: 'i-lucide-bot',
                    to: scoped('settings/agent-bots'),
                },
                {
                    name: 'Settings Macros',
                    productFeature: 'macros',
                    label: t('SIDEBAR.MACROS'),
                    icon: 'i-lucide-toy-brick',
                    to: scoped('settings/macros'),
                },
                {
                    name: 'Settings Canned Responses',
                    label: t('SIDEBAR.CANNED_RESPONSES'),
                    icon: 'i-lucide-message-square-quote',
                    to: scoped('settings/canned-response/list'),
                },
                {
                    name: 'Settings Integrations',
                    productFeature: 'integrations',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.INTEGRATIONS'),
                    icon: 'i-lucide-blocks',
                    to: scoped('settings/integrations'),
                },
                {
                    name: 'Settings Data',
                    productFeature: 'dataManagement',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.DATA'),
                    icon: 'i-lucide-database',
                    to: scoped('settings/data/imports'),
                },
                {
                    name: 'Conversation Workflow',
                    productFeature: 'conversationWorkflow',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.CONVERSATION_WORKFLOW'),
                    icon: 'i-lucide-workflow',
                    to: scoped('settings/conversation-workflow'),
                },
                {
                    name: 'Settings Security',
                    productFeature: 'workspaceSecurity',
                    permissions: ['administrator'],
                    label: t('SIDEBAR.SECURITY'),
                    icon: 'i-lucide-shield',
                    to: scoped('settings/security'),
                },
            ],
        },
    ]);
}
