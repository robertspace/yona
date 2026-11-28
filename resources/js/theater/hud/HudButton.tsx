import type { ButtonHTMLAttributes } from 'react';

interface HudButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    icon: string;
    label?: string;
    active?: boolean;
    badge?: number;
    variant?: 'default' | 'danger';
}

// Nút trên thanh điều khiển của phòng (nền tối như trình phát video): trong suốt, sáng lên khi rê chuột,
// bật thì nền màu thương hiệu. Cao 40px; không có chữ thì cần aria-label.
export default function HudButton({ icon, label, active = false, badge = 0, variant = 'default', className = '', ...buttonProps }: HudButtonProps) {
    const tone =
        variant === 'danger' ? 'bg-n-ruby-9 text-white hover:bg-n-ruby-10' : active ? 'bg-n-brand text-white' : 'text-n-slate-12 hover:bg-n-alpha-3';
    return (
        <button
            type="button"
            {...buttonProps}
            className={`relative flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-medium transition active:scale-95 ${tone} ${className}`}
        >
            <span className={`${icon} size-5 shrink-0`} aria-hidden />
            {label && <span className="whitespace-nowrap">{label}</span>}
            {badge > 0 && (
                <span className="absolute -end-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-n-ruby-9 px-1 text-[0.625rem] font-semibold leading-none text-white tabular-nums">
                    {badge > 99 ? '99+' : badge}
                </span>
            )}
        </button>
    );
}
