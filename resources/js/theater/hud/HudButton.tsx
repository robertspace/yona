import type { ButtonHTMLAttributes } from 'react';

interface HudButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    icon: string;
    label?: string;
    active?: boolean;
}

// Nút nổi trên cảnh 3D: nền đặc ở mọi trạng thái (nền bán trong của nút thường lẫn vào cảnh tối),
// vùng chạm cao 40px, có chữ thì hiện chữ, không thì chỉ icon và cần aria-label.
export default function HudButton({ icon, label, active = false, className = '', ...buttonProps }: HudButtonProps) {
    const tone = active ? 'bg-n-brand text-white' : 'bg-n-surface-raised text-n-slate-12 hover:bg-n-surface-panel';
    return (
        <button
            type="button"
            {...buttonProps}
            className={`flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-medium shadow-overlay transition active:scale-95 ${tone} ${className}`}
        >
            <span className={`${icon} size-4 shrink-0`} aria-hidden />
            {label && <span className="whitespace-nowrap">{label}</span>}
        </button>
    );
}
