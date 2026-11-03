import Icon from 'dashboard/components-next/icon/Icon';

// Lối vào nhẹ của một nhóm hội thoại không gấp (đã hẹn nhắc, bạn đang đợi họ): một dòng
// dưới dải chờ trả lời, nhường dải màu cho việc đang chờ chính mình.
export default function QuietListStrip({
    icon,
    label,
    detail,
    ariaLabel,
    onClick,
}: {
    icon: string;
    label: string;
    // Giờ hẹn, lúc đã đợi: luôn hiện đủ, tên dài thì phần tên bị cắt trước.
    detail: string;
    ariaLabel: string;
    onClick: () => void;
}) {
    return (
        <div className="px-3 pb-2">
            <button
                type="button"
                aria-label={ariaLabel}
                className="flex items-center gap-2 w-full min-w-0 min-h-9 rounded-xl px-3 py-1.5 text-start text-n-slate-11 transition-colors bg-n-alpha-1 hover:bg-n-alpha-2 active:scale-[0.99]"
                onClick={onClick}
            >
                <Icon icon={icon} className="size-4 shrink-0 text-n-amber-11" />
                <span className="min-w-0 text-[13px] leading-5 truncate">{label}</span>
                <span className="shrink-0 -ms-1 text-[13px] leading-5 tabular-nums">· {detail}</span>
                <Icon icon="i-lucide-chevron-right" className="size-4 shrink-0 ms-auto" />
            </button>
        </div>
    );
}
