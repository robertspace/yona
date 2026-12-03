import type { ReactNode } from 'react';

import { t } from '../../i18n';
import HudButton from '../hud/HudButton';

export type SidebarTab = 'screen' | 'chat' | 'character';

interface RoomSidebarProps {
    tab: SidebarTab;
    onTabChange: (tab: SidebarTab) => void;
    unreadChat: number;
    onClose: () => void;
    screen: ReactNode;
    chat: ReactNode;
    character: ReactNode;
}

const TABS: { tab: SidebarTab; label: string; icon: string }[] = [
    { tab: 'screen', label: 'THEATER.ROOM.SIDEBAR.SCREEN', icon: 'i-lucide-list-video' },
    { tab: 'chat', label: 'THEATER.ROOM.SIDEBAR.CHAT', icon: 'i-lucide-message-circle' },
    { tab: 'character', label: 'THEATER.ROOM.SIDEBAR.CHARACTER', icon: 'i-lucide-user-round' },
];

// Thanh bên như trang xem YouTube: màn chiếu với hàng chờ, và trò chuyện của phòng. Máy tính: cột cố định
// bên phải; điện thoại: tấm trượt từ đáy phủ lên cảnh. Cả hai thẻ luôn dựng để giữ chữ đang gõ khi đổi thẻ.
export default function RoomSidebar({ tab, onTabChange, unreadChat, onClose, screen, chat, character }: RoomSidebarProps) {
    return (
        <aside className="absolute inset-x-0 bottom-0 flex h-[70dvh] flex-col overflow-hidden rounded-t-2xl border-t border-n-weak bg-n-surface-panel text-n-slate-12 shadow-overlay md:inset-x-auto md:inset-y-0 md:end-0 md:h-auto md:w-[22rem] md:rounded-none md:border-s md:border-t-0 md:shadow-none xl:w-[25rem]">
            <header className="flex h-14 shrink-0 items-center gap-2 border-b border-n-weak px-3">
                <div role="tablist" className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-full bg-n-alpha-2 p-1">
                    {TABS.map(option => {
                        const selected = option.tab === tab;
                        const badge = option.tab === 'chat' ? unreadChat : 0;
                        return (
                            <button
                                key={option.tab}
                                type="button"
                                role="tab"
                                aria-selected={selected}
                                onClick={() => onTabChange(option.tab)}
                                className={`flex h-8 min-w-0 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-medium transition ${selected ? 'bg-n-slate-12 text-n-slate-1' : 'text-n-slate-11 hover:text-n-slate-12'}`}
                            >
                                <span className={`${option.icon} size-4 shrink-0`} aria-hidden />
                                <span className="truncate">{t(option.label)}</span>
                                {badge > 0 && <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-n-ruby-9 px-1 text-[0.625rem] font-semibold leading-none text-white tabular-nums">{badge > 99 ? '99+' : badge}</span>}
                            </button>
                        );
                    })}
                </div>
                <HudButton icon="i-lucide-x" aria-label={t('THEATER.ROOM.SIDEBAR.HIDE')} title={t('THEATER.ROOM.SIDEBAR.HIDE')} onClick={onClose} />
            </header>
            <div role="tabpanel" className={tab === 'screen' ? 'min-h-0 flex-1 overflow-y-auto p-4' : 'hidden'}>
                {screen}
            </div>
            <div role="tabpanel" className={tab === 'chat' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
                {chat}
            </div>
            <div role="tabpanel" className={tab === 'character' ? 'min-h-0 flex-1 overflow-y-auto' : 'hidden'}>
                {character}
            </div>
        </aside>
    );
}
