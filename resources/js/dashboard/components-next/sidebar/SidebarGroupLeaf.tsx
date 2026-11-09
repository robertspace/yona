import { useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { Link } from '@inertiajs/react';

import ContextMenu from 'dashboard/components/ui/ContextMenu';
import { t } from '../../../i18n';
import Icon from 'dashboard/components-next/icon/Icon';
import ChannelIcon from 'dashboard/components-next/icon/ChannelIcon';
import type { ChannelIconInbox } from 'dashboard/components-next/icon/ChannelIcon';
import SidebarUnreadBadge from './SidebarUnreadBadge';

// Port từ sidebar/SidebarGroupLeaf.vue — tree-line connector giữ nguyên chuỗi class
const TREE_CONNECTOR =
    "child-item before:content-[''] before:absolute before:start-0 before:w-0.5 before:h-full before:bg-n-slate-4 first:before:rounded-t last:before:h-1/5 last:after:content-[''] last:after:absolute last:after:start-0 last:after:bottom-[calc(50%_-_2px)] last:after:h-3 last:after:w-2.5 last:after:border-b-2 last:after:border-s-2 last:after:rounded-es last:after:border-n-slate-4";

// Hành động trên một mục: mở bằng chuột phải hoặc nút ba chấm (luôn hiện trên màn cảm ứng).
// Có `children` thì là mục mở menu con; `checked` đánh dấu lựa chọn đang dùng trong một nhóm chọn một.
export interface SidebarLeafAction {
    key: string;
    icon: string;
    label: string;
    hint?: string;
    checked?: boolean;
    onSelect?: () => void;
    children?: SidebarLeafAction[];
}

// Màn hẹp không đủ chỗ mở menu con sang bên: mở ngay bên dưới mục cha.
const SIDE_SUBMENU_MIN_WIDTH = 640;
const SUBMENU_WIDTH = 224;

function LeafActionMenu({ actions, onDone }: { actions: SidebarLeafAction[]; onDone: () => void }) {
    const [openKey, setOpenKey] = useState<string | null>(null);
    const [opensLeft, setOpensLeft] = useState(false);
    const isNarrow = window.innerWidth < SIDE_SUBMENU_MIN_WIDTH;

    const open = (key: string, row: HTMLElement) => {
        setOpensLeft(row.getBoundingClientRect().right + SUBMENU_WIDTH > window.innerWidth);
        setOpenKey(key);
    };

    return (
        <div role="menu" className="p-1 rounded-md overlay-surface min-w-52 max-w-[calc(100vw-2rem)]">
            {actions.map(action => {
                if (!action.children) {
                    return (
                        <div key={action.key} onMouseEnter={() => setOpenKey(null)}>
                            <LeafActionItem action={action} onDone={onDone} />
                        </div>
                    );
                }
                const isOpen = openKey === action.key;
                return (
                    <div
                        key={action.key}
                        className="relative"
                        onMouseEnter={event => !isNarrow && open(action.key, event.currentTarget)}
                    >
                        <div
                            role="menuitem"
                            aria-haspopup="menu"
                            aria-expanded={isOpen}
                            className={`text-n-slate-12 min-h-7 flex items-center gap-2 p-1 rounded-md cursor-pointer hover:bg-n-brand hover:text-white ${isOpen ? 'bg-n-slate-3' : ''}`}
                            onClick={event => {
                                event.stopPropagation();
                                if (isOpen) setOpenKey(null);
                                else open(action.key, event.currentTarget.parentElement as HTMLElement);
                            }}
                        >
                            <span className={`${action.icon} size-3.5 flex-shrink-0`} aria-hidden="true" />
                            <span className="flex-1 min-w-0 text-xs">
                                <span className="block truncate">{action.label}</span>
                                {action.hint ? <span className="block truncate text-xxs opacity-70">{action.hint}</span> : null}
                            </span>
                            <span
                                className={`i-lucide-chevron-right size-3.5 flex-shrink-0 ${isNarrow && isOpen ? 'rotate-90' : ''}`}
                                aria-hidden="true"
                            />
                        </div>
                        {isOpen ? (
                            <div
                                role="menu"
                                style={isNarrow ? undefined : { width: SUBMENU_WIDTH }}
                                className={
                                    isNarrow
                                        ? 'ms-4 mt-0.5 border-s border-n-weak ps-1'
                                        : `absolute top-0 p-1 rounded-md overlay-surface ${opensLeft ? 'end-full me-1' : 'start-full ms-1'}`
                                }
                            >
                                {action.children.map(child => (
                                    <LeafActionItem key={child.key} action={child} onDone={onDone} />
                                ))}
                            </div>
                        ) : null}
                    </div>
                );
            })}
        </div>
    );
}

function LeafActionItem({ action, onDone }: { action: SidebarLeafAction; onDone: () => void }) {
    return (
        <div
            role={action.checked === undefined ? 'menuitem' : 'menuitemradio'}
            aria-checked={action.checked}
            className="text-n-slate-12 min-h-7 flex items-center gap-2 p-1 rounded-md cursor-pointer hover:bg-n-brand hover:text-white"
            onClick={event => {
                event.stopPropagation();
                onDone();
                action.onSelect?.();
            }}
        >
            <span className={`${action.icon} size-3.5 flex-shrink-0`} aria-hidden="true" />
            <span className="flex-1 min-w-0 text-xs">
                <span className="block truncate">{action.label}</span>
                {action.hint ? <span className="block truncate text-xxs opacity-70">{action.hint}</span> : null}
            </span>
            {action.checked === undefined ? null : (
                <span
                    className={`grid place-content-center size-3.5 rounded-full border flex-shrink-0 ${action.checked ? 'border-n-brand bg-n-brand' : 'border-n-slate-8'}`}
                    aria-hidden="true"
                >
                    {action.checked ? <span className="size-1.5 rounded-full bg-white" /> : null}
                </span>
            )}
        </div>
    );
}

interface SidebarGroupLeafProps {
    label: string;
    to: string;
    icon?: string | ReactNode;
    active?: boolean;
    badgeCount?: number;
    hideTreeLine?: boolean;
    thinTreeLine?: boolean;
    hidden?: boolean;
    component?: (props: { label: string; active: boolean; badgeCount?: number }) => ReactNode;
    actions?: SidebarLeafAction[];
}

// Port từ sidebar/ChannelLeaf.vue — nội dung mục Channels: icon kênh + nhãn +
// huy hiệu chưa đọc + cảnh báo mất phiên xác thực (Zalo/Facebook/…). Dùng qua
// prop `component` của SidebarGroupLeaf: SidebarSubGroup (mục lồng như Channels)
// chỉ chuyển tiếp `component`, không có field riêng cho danh tính kênh, nên
// menuItems.ts truyền dữ liệu inbox trực tiếp qua đây thay vì qua props phẳng.
export function SidebarChannelLeafContent({
    label,
    badgeCount = 0,
    inbox,
    silenced = false,
}: {
    label: string;
    badgeCount?: number;
    inbox: ChannelIconInbox & { reauthorization_required?: boolean };
    silenced?: boolean;
}) {
    return (
        <>
            <span className={`size-4 grid place-content-center rounded-full ${silenced ? 'opacity-50' : ''}`}>
                <ChannelIcon inbox={inbox} className="size-4" />
            </span>
            <div className={`flex-1 truncate min-w-0 text-sm ${silenced ? 'opacity-50' : ''}`}>{label}</div>
            {silenced ? <Icon icon="i-lucide-bell-off" className="size-3.5 shrink-0 text-n-slate-10" /> : null}
            <SidebarUnreadBadge count={badgeCount} muted={silenced} />
            {inbox.reauthorization_required ? (
                <span
                    title={t('SIDEBAR.REAUTHORIZE')}
                    className="grid place-content-center size-5 rounded-full bg-n-ruby-5/60 shrink-0"
                >
                    <Icon icon="i-lucide-triangle-alert" className="size-3 text-n-ruby-9" />
                </span>
            ) : null}
        </>
    );
}

export default function SidebarGroupLeaf({
    label,
    to,
    icon = null,
    active = false,
    badgeCount = 0,
    hideTreeLine = false,
    thinTreeLine = false,
    hidden = false,
    component,
    actions = [],
}: SidebarGroupLeafProps) {
    const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null);
    const hasActions = actions.length > 0;

    const openMenuAtPointer = (event: MouseEvent) => {
        event.preventDefault();
        setMenuPosition({ x: event.clientX, y: event.clientY });
    };

    const openMenuBelowButton = (event: MouseEvent<HTMLButtonElement>) => {
        const buttonRect = event.currentTarget.getBoundingClientRect();
        setMenuPosition({ x: buttonRect.left, y: buttonRect.bottom + 4 });
    };

    return (
        <li
            className={[
                'group/leaf py-0.5 ps-2 ms-3 relative text-n-slate-11 min-w-0',
                hideTreeLine ? '' : TREE_CONNECTOR,
                !hideTreeLine && thinTreeLine ? 'before:!w-px last:after:!border-b last:after:!border-s' : '',
                hidden ? 'hidden' : '',
            ]
                .filter(Boolean)
                .join(' ')}
        >
            <Link
                href={to}
                title={label}
                className={`flex h-8 items-center gap-2 px-2 py-1 rounded-lg ltr:hover:bg-gradient-to-r rtl:hover:bg-gradient-to-l from-transparent via-n-slate-3/70 to-n-slate-3/70 group min-w-0 ${
                    active ? 'text-n-slate-12 bg-n-surface-selected active' : ''
                } ${hasActions ? '[@media(hover:none)]:pe-9' : ''}`}
                onContextMenu={hasActions ? openMenuAtPointer : undefined}
            >
                {component ? (
                    component({ label, active, badgeCount })
                ) : (
                    <>
                        {icon ? (
                            <span className="size-4 grid place-content-center rounded-full">
                                <Icon icon={icon} className="size-4 inline-block" />
                            </span>
                        ) : null}
                        <div className="flex-1 truncate min-w-0 text-sm">{label}</div>
                        <SidebarUnreadBadge count={badgeCount} />
                    </>
                )}
            </Link>
            {hasActions ? (
                <button
                    type="button"
                    aria-label={t('SIDEBAR.ITEM_MENU', { name: label })}
                    aria-haspopup="menu"
                    aria-expanded={menuPosition !== null}
                    className={`absolute top-1/2 -translate-y-1/2 end-1 grid place-content-center size-7 rounded-md bg-n-slate-3 text-n-slate-11 hover:text-n-slate-12 focus-visible:opacity-100 [@media(hover:none)]:bg-transparent [@media(hover:none)]:opacity-100 ${
                        menuPosition ? 'opacity-100' : 'opacity-0 group-hover/leaf:opacity-100'
                    }`}
                    onClick={openMenuBelowButton}
                >
                    <Icon icon="i-lucide-ellipsis" className="size-4" />
                </button>
            ) : null}
            {menuPosition ? (
                <ContextMenu x={menuPosition.x} y={menuPosition.y} onClose={() => setMenuPosition(null)}>
                    <LeafActionMenu actions={actions} onDone={() => setMenuPosition(null)} />
                </ContextMenu>
            ) : null}
        </li>
    );
}
