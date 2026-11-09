import { useEffect, useMemo, useRef, useState } from 'react';
import { usePage } from '@inertiajs/react';

import { t } from '../../../i18n';
import Logo from 'dashboard/components-next/icon/Logo';
import SidebarGroup from './SidebarGroup';
import SidebarProfileMenu from './SidebarProfileMenu';
import SidebarAccountSwitcher from './SidebarAccountSwitcher';
import { buildMenuItems } from './menuItems';
import SidebarChannelsEditor from './SidebarChannelsEditor';
import { useChannelPreferences } from './useChannelPreferences';
import { useChannelNotifications } from 'dashboard/notifications/channelNotifications';
import Icon from 'dashboard/components-next/icon/Icon';
import { useCustomViews } from 'dashboard/composables/useCustomViews';
import { SidebarContextProvider, useSidebarResize, COLLAPSED_THRESHOLD, MOBILE_DRAWER_WIDTH } from './provider';
import { filterMenuByRole } from './permissions';
import { useConversationUnreadCounts } from './useConversationUnreadCounts';
import NotificationBell from 'dashboard/notifications/components/NotificationBell';
import { useNotificationsUnreadInboxCounts } from 'dashboard/notifications/useUnreadCount';
import { openCommandBar } from 'dashboard/commands/commandBarStore';
import { keyLabel } from 'shared/helpers/kbd';
import type { DashboardPageProps } from '../../types';
import { SETTINGS_MENU_NAME } from 'dashboard/settings/shell/settingsPages';
import VoicePanel from 'dashboard/calls/VoicePanel';
import { useCallSession } from 'dashboard/calls/callSession';

// Port từ components-next/sidebar/Sidebar.vue
// (soạn hội thoại mới nằm cạnh ô tìm ở danh sách hội thoại; ChangelogCard
// cloud-only bỏ; sort menu + keyboard shortcuts vào sau; SidebarSortMenu chưa port)
export default function Sidebar({
    isMobileSidebarOpen = false,
    onCloseMobileSidebar,
}: {
    isMobileSidebarOpen?: boolean;
    onCloseMobileSidebar?: () => void;
} = {}) {
    const { currentAccount, currentAccountUser, inboxes = [], teams = [] } = usePage<DashboardPageProps>().props;
    const accountId = currentAccount.id;
    const role = currentAccountUser.role;
    const features = currentAccount.features ?? {};
    const conversationCustomViews = useCustomViews(accountId, 'conversation');
    const contactCustomViews = useCustomViews(accountId, 'contact');
    // watch([accountId, hasConversationUnreadCounts], fetchConversationUnreadCounts) của Sidebar.vue.
    const conversationUnreadCounts = useConversationUnreadCounts();
    const call = useCallSession();
    // Badge từng kênh đếm y như số trên chuông, chỉ chia theo kênh.
    const inboxUnreadCounts = useNotificationsUnreadInboxCounts();
    const unreadCounts = useMemo(
        () => ({ ...conversationUnreadCounts, inboxes: inboxUnreadCounts }),
        [conversationUnreadCounts, inboxUnreadCounts],
    );

    const { channels, visibleInboxes, reorder, toggleHidden, rename } = useChannelPreferences(inboxes);
    const [isArrangingChannels, setArrangingChannels] = useState(false);
    const channelNotifications = useChannelNotifications();
    const channelControls = useMemo(
        () => ({
            headerAction: isArrangingChannels ? null : (
                <button
                    type="button"
                    title={t('SIDEBAR.CHANNEL_PREFERENCES.ARRANGE')}
                    aria-label={t('SIDEBAR.CHANNEL_PREFERENCES.ARRANGE')}
                    onClick={event => {
                        event.stopPropagation();
                        setArrangingChannels(true);
                    }}
                    className="flex size-6 flex-shrink-0 items-center justify-center rounded-md text-n-slate-10 hover:bg-n-surface-hover hover:text-n-slate-12 focus-visible:bg-n-surface-hover focus-visible:outline-none"
                >
                    <Icon icon="i-lucide-arrow-up-down" className="size-3.5 shrink-0" />
                </button>
            ),
            replacement: isArrangingChannels ? (
                <SidebarChannelsEditor
                    channels={channels}
                    onReorder={reorder}
                    onToggleHidden={toggleHidden}
                    onRename={rename}
                    onDone={() => setArrangingChannels(false)}
                />
            ) : null,
            notifications: channelNotifications,
        }),
        [isArrangingChannels, channels, reorder, toggleHidden, rename, channelNotifications],
    );

    const [windowWidth, setWindowWidth] = useState(() => window.innerWidth);
    const isMobile = windowWidth < 768;

    const [expandedItem, setExpandedItemState] = useState<string | null>(null);
    const setExpandedItem = (name: string) =>
        setExpandedItemState(current => (current === name ? null : name));

    const { sidebarWidth, widthRef, isCollapsed, setSidebarWidth, saveWidth, snapToCollapsed, snapToExpanded } =
        useSidebarResize();

    const isEffectivelyCollapsed = !isMobile && isCollapsed;

    const [isResizing, setResizing] = useState(false);
    const resizeState = useRef({ startX: 0, startWidth: 0 });

    const [activePopover, setActivePopover] = useState<string | null>(null);
    const closeTimeout = useRef<number | undefined>(undefined);
    const scheduleClose = (delay = 150) => {
        window.clearTimeout(closeTimeout.current);
        closeTimeout.current = window.setTimeout(() => setActivePopover(null), delay);
    };
    const cancelClose = () => window.clearTimeout(closeTimeout.current);

    useEffect(() => {
        const onResize = () => setWindowWidth(window.innerWidth);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    useEffect(() => {
        const onWindowBlur = () => setActivePopover(null);
        window.addEventListener('blur', onWindowBlur);
        document.addEventListener('mouseleave', onWindowBlur);
        return () => {
            window.removeEventListener('blur', onWindowBlur);
            document.removeEventListener('mouseleave', onWindowBlur);
        };
    }, []);

    useEffect(() => {
        if (!isResizing) return;

        const getClientX = (event: MouseEvent | TouchEvent) =>
            'touches' in event ? event.touches[0].clientX : event.clientX;

        const onMove = (event: MouseEvent | TouchEvent) => {
            const delta = getClientX(event) - resizeState.current.startX;
            setSidebarWidth(resizeState.current.startWidth + delta);
        };
        const onEnd = () => {
            setResizing(false);
            Object.assign(document.body.style, { cursor: '', userSelect: '' });
            if (widthRef.current < COLLAPSED_THRESHOLD) {
                snapToCollapsed();
            } else {
                saveWidth();
            }
        };

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onEnd);
        document.addEventListener('touchmove', onMove, { passive: false });
        document.addEventListener('touchend', onEnd);
        return () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onEnd);
            document.removeEventListener('touchmove', onMove);
            document.removeEventListener('touchend', onEnd);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isResizing]);

    const onResizeStart = (clientX: number) => {
        setResizing(true);
        resizeState.current = { startX: clientX, startWidth: widthRef.current };
        Object.assign(document.body.style, { cursor: 'col-resize', userSelect: 'none' });
    };

    const menuItems = useMemo(
        () =>
            filterMenuByRole(
                buildMenuItems(
                    accountId,
                    teams,
                    unreadCounts,
                    conversationCustomViews,
                    contactCustomViews,
                    visibleInboxes,
                    channelControls,
                ),
                role,
                features,
            ),
        [
            accountId,
            teams,
            unreadCounts,
            conversationCustomViews,
            contactCustomViews,
            visibleInboxes,
            channelControls,
            role,
            features,
        ],
    );

    // Cài đặt mở từ nút hồ sơ ở chân sidebar, không nằm trong danh sách điều hướng.
    const navItems = menuItems.filter(item => item.name !== SETTINGS_MENU_NAME);

    const asideRef = useRef<HTMLElement>(null);

    useEffect(() => {
        if (!isMobileSidebarOpen) return;
        const onClickOutside = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            if (asideRef.current?.contains(target)) return;
            // Nền mờ của popover (panel chuông trên điện thoại) chỉ đóng popover, giữ ngăn kéo.
            if (target.closest('#mobile-sidebar-launcher, [data-popover-content], [data-popover-backdrop]')) return;
            onCloseMobileSidebar?.();
        };
        document.addEventListener('mousedown', onClickOutside);
        return () => document.removeEventListener('mousedown', onClickOutside);
    }, [isMobileSidebarOpen, onCloseMobileSidebar]);

    // Ô tìm kiếm mở bảng lệnh Ctrl+K (tìm tính năng, chuyển trang); không còn trang tìm kiếm riêng.
    const openSearch = () => {
        onCloseMobileSidebar?.();
        openCommandBar();
    };

    return (
        <SidebarContextProvider
            value={{
                expandedItem,
                setExpandedItem,
                isCollapsed: isEffectivelyCollapsed,
                opensFirstChildOnExpand: !isMobile,
                isResizing,
                sidebarWidth,
                activePopover,
                setActivePopover,
                scheduleClose,
                cancelClose,
            }}
        >
            <aside
                ref={asideRef}
                className={[
                    'bg-n-surface-sidebar flex flex-col text-sm pb-px fixed top-0 ltr:left-0 rtl:right-0 h-full max-md:h-dvh z-40 md:relative md:flex-shrink-0 md:ltr:translate-x-0 md:rtl:translate-x-0',
                    isMobileSidebarOpen ? 'shadow-overlay md:shadow-none' : 'ltr:-translate-x-full rtl:translate-x-full',
                    !isResizing ? 'transition-transform duration-200 ease-out md:transition-[width]' : '',
                ]
                    .filter(Boolean)
                    .join(' ')}
                style={{ width: `${isMobile ? MOBILE_DRAWER_WIDTH : sidebarWidth}px` }}
            >
                <section className={`grid ${isEffectivelyCollapsed ? 'mt-3 mb-6 gap-4' : 'mt-1 mb-4 gap-2'}`}>
                    <div
                        className={`flex gap-2 items-center min-w-0 ${
                            isEffectivelyCollapsed ? 'justify-center px-1' : 'px-2'
                        }`}
                    >
                        {isEffectivelyCollapsed ? (
                            <SidebarAccountSwitcher isCollapsed />
                        ) : (
                            <>
                                <div className="grid flex-shrink-0 place-content-center size-6">
                                    <Logo className="size-4" />
                                </div>
                                <div className="flex-shrink-0 w-px h-3 bg-n-strong" />
                                <SidebarAccountSwitcher />
                            </>
                        )}
                    </div>
                    <div className={`flex gap-2 min-w-0 ${isEffectivelyCollapsed ? 'flex-col items-center' : 'px-2'}`}>
                        {!isEffectivelyCollapsed ? (
                            <button
                                type="button"
                                title={t('SIDEBAR.GLOBAL_SEARCH_HINT')}
                                className="flex gap-2 items-center px-2 py-1 w-full min-w-0 h-7 rounded-lg bg-n-surface-field hover:bg-n-surface-field-hover transition-colors duration-100 ease-out"
                                onClick={openSearch}
                            >
                                <span className="flex-shrink-0 i-lucide-search size-4 text-n-slate-10" />
                                <span className="flex-grow min-w-0 truncate text-start text-n-slate-10">
                                    {t('SIDEBAR.GLOBAL_SEARCH')}
                                </span>
                                <span className="flex-shrink-0 text-xs text-n-slate-10 max-md:hidden">{`${keyLabel('mod')} K`}</span>
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="flex items-center justify-center size-8 rounded-lg bg-n-surface-field hover:bg-n-surface-field-hover transition-colors duration-100 ease-out"
                                title={t('SIDEBAR.GLOBAL_SEARCH_HINT')}
                                onClick={openSearch}
                            >
                                <span className="i-lucide-search size-4 text-n-slate-11" />
                            </button>
                        )}
                        <NotificationBell isCollapsed={isEffectivelyCollapsed} onNavigate={onCloseMobileSidebar} />
                    </div>
                </section>
                <nav
                    className={`grid overflow-y-scroll flex-grow gap-2 pb-5 no-scrollbar min-w-0 ${
                        isEffectivelyCollapsed ? 'px-1' : 'px-2'
                    }`}
                >
                    <ul
                        className={`flex flex-col gap-1 m-0 list-none min-w-0 ${
                            isEffectivelyCollapsed ? 'items-center' : ''
                        }`}
                    >
                        {navItems.map(item => (
                            <SidebarGroup key={item.name} accountId={accountId} {...item} />
                        ))}
                    </ul>
                </nav>
                <section className="flex relative flex-col flex-shrink-0 gap-1 justify-between items-center pb-[env(safe-area-inset-bottom)]">
                    <div className="pointer-events-none absolute inset-x-0 -top-[1.938rem] h-8 bg-gradient-to-t from-n-surface-sidebar to-transparent" />
                    {call.room && !isMobile ? (
                        <VoicePanel room={call.room} local={call.local} actions={call.actions} isCollapsed={isEffectivelyCollapsed} />
                    ) : null}
                    <div
                        className={`px-1 py-1.5 flex-shrink-0 flex w-full z-50 gap-2 items-center ${
                            isEffectivelyCollapsed ? 'justify-center' : 'justify-between'
                        }`}
                    >
                        <SidebarProfileMenu isCollapsed={isEffectivelyCollapsed} />
                    </div>
                </section>
                {/* Resize Handle (desktop only) */}
                <div
                    className="hidden md:block absolute top-0 h-full w-1 cursor-col-resize z-40 ltr:right-0 rtl:left-0 group"
                    onMouseDown={event => {
                        event.preventDefault();
                        onResizeStart(event.clientX);
                    }}
                    onTouchStart={event => {
                        onResizeStart(event.touches[0].clientX);
                    }}
                    onDoubleClick={() => (isCollapsed ? snapToExpanded() : snapToCollapsed())}
                >
                    <div
                        className={`absolute top-0 h-full w-px ltr:right-0 rtl:left-0 bg-transparent group-hover:bg-n-brand transition-colors ${
                            isResizing ? 'bg-n-brand' : ''
                        }`}
                    />
                </div>
            </aside>
        </SidebarContextProvider>
    );
}
