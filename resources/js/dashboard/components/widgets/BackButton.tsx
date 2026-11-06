import { router, usePage } from '@inertiajs/react';

import { accountScopedUrl } from 'dashboard/helper/URLHelper';
import type { DashboardPageProps } from '../../types';

import { t } from '../../../i18n';

// Port từ dashboard/components/widgets/BackButton.vue.
interface BackButtonProps {
    backUrl?: string;
    // Trang mở ở tab mới không có lịch sử để lùi về: đi tới đây (mặc định là hộp thư).
    fallbackUrl?: string;
    buttonLabel?: string;
    compact?: boolean;
    // Điện thoại: chỉ còn mũi tên trong ô chạm 44px, chữ vẫn đọc được bằng trình đọc màn hình.
    isIconOnlyBelowMd?: boolean;
    className?: string;
}

interface NavigationHistory {
    canGoBack: boolean;
}

// Navigation API chỉ đếm các mục cùng origin, nên phân biệt được tab mới mở thẳng link (hoặc
// đến từ trang khác) với lịch sử trong app. Trình duyệt chưa có API thì dựa vào history.length.
function canGoBackInApp(): boolean {
    const navigation = (window as Window & { navigation?: NavigationHistory }).navigation;
    return navigation ? navigation.canGoBack : window.history.length > 1;
}

export default function BackButton({
    backUrl = '',
    fallbackUrl = '',
    buttonLabel = '',
    compact = false,
    isIconOnlyBelowMd = false,
    className = '',
}: BackButtonProps) {
    const accountId = usePage<DashboardPageProps>().props.currentAccount?.id;

    const goBack = () => {
        if (backUrl !== '') {
            router.visit(backUrl);
        } else if (canGoBackInApp()) {
            window.history.back();
        } else {
            router.visit(fallbackUrl || (accountId ? accountScopedUrl(accountId, 'dashboard') : '/app'));
        }
    };

    return (
        <button
            type="button"
            className={`flex items-center p-0 font-normal cursor-pointer text-n-slate-11 ${compact ? 'text-sm' : 'text-base'} ${
                isIconOnlyBelowMd ? 'max-md:justify-center max-md:size-11 max-md:shrink-0' : ''
            } ${className}`}
            onClickCapture={goBack}
        >
            <i className={`i-lucide-chevron-left -ml-1 text-lg ${isIconOnlyBelowMd ? 'max-md:ml-0 max-md:text-xl' : ''}`} />
            <span className={isIconOnlyBelowMd ? 'max-md:sr-only' : ''}>{buttonLabel || t('GENERAL_SETTINGS.BACK')}</span>
        </button>
    );
}
