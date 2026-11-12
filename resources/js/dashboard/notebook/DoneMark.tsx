import Icon from 'dashboard/components-next/icon/Icon';

// Ghi chú đã xong không gạch chữ: thẻ màu phủ một lớp mờ có dấu tích ở giữa (DoneOverlay),
// dòng chữ có dấu tích đứng trước (DoneMark). Một chỗ cho mọi nơi trên lịch.
export function DoneMark({ className = '' }: { className?: string }) {
    return (
        <span aria-hidden className={`inline-grid size-4 shrink-0 place-content-center rounded-full bg-n-teal-9 text-white ${className}`.trim()}>
            <Icon icon="i-lucide-check" className="size-3" />
        </span>
    );
}

export function DoneOverlay() {
    return (
        <span aria-hidden className="pointer-events-none absolute inset-0 grid place-content-center rounded-[inherit] bg-white/55">
            <DoneMark className="size-5 shadow-sm" />
        </span>
    );
}
