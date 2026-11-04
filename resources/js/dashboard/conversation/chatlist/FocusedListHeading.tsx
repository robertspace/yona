import Icon from 'dashboard/components-next/icon/Icon';
import { t } from '../../../i18n';

// Tiêu đề khi danh sách hội thoại đang xem riêng một nhóm (chờ trả lời, đã hẹn nhắc): nút quay lại, tên, số, lời nhắc.
export default function FocusedListHeading({
    icon,
    heading,
    count,
    hint,
    onBack,
    action,
}: {
    icon: string;
    heading: string;
    count: number;
    hint: string;
    onBack: () => void;
    action?: { label: string; run: () => void } | null;
}) {
    return (
        <div className="flex flex-col gap-1 px-4 pb-2">
            <div className="flex items-center gap-2 min-w-0">
                <button
                    type="button"
                    aria-label={t('CHAT_LIST.FOCUSED_LIST_BACK')}
                    title={t('CHAT_LIST.FOCUSED_LIST_BACK')}
                    className="grid place-content-center size-8 shrink-0 -ms-2 rounded-lg text-n-slate-11 hover:bg-n-alpha-2 active:scale-[0.97]"
                    onClick={onBack}
                >
                    <Icon icon="i-lucide-arrow-left" className="size-4" />
                </button>
                <Icon icon={icon} className="size-4 shrink-0 text-n-amber-11" />
                <h2 className="flex-1 min-w-0 mb-0 text-sm font-semibold truncate text-n-slate-12">{heading}</h2>
                <span className="shrink-0 rounded-full bg-n-amber-3 px-2 text-xs font-medium leading-5 tabular-nums text-n-amber-11">{count}</span>
                {action && count > 0 ? (
                    <button
                        type="button"
                        className="shrink-0 h-8 -me-2 px-2 rounded-lg text-xs font-medium text-n-slate-11 hover:bg-n-alpha-2 hover:text-n-slate-12 active:scale-[0.97]"
                        onClick={action.run}
                    >
                        {action.label}
                    </button>
                ) : null}
            </div>
            <p className="mb-0 text-xs text-n-slate-11">{hint}</p>
        </div>
    );
}
