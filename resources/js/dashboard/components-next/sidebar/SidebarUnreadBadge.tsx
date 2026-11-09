import { formatUnreadCount } from 'dashboard/helper/notificationTray';

// Port từ sidebar/SidebarUnreadBadge.vue
// `muted`: kênh đang tắt tiếng vẫn đếm chưa đọc nhưng số xám đi, không giành chú ý.
export default function SidebarUnreadBadge({ count = 0, muted = false }: { count?: number | string; muted?: boolean }) {
    const normalizedCount = Number(count);
    if (!Number.isFinite(normalizedCount) || normalizedCount <= 0) return null;

    return (
        <span
            data-test-id="sidebar-unread-badge"
            className={`inline-grid h-4 min-w-4 place-items-center rounded-full px-1 text-xxs font-medium leading-4 flex-shrink-0 ${muted ? 'bg-n-slate-5 text-n-slate-11' : 'bg-n-ruby-9 text-white'}`}
        >
            {formatUnreadCount(normalizedCount)}
        </span>
    );
}
