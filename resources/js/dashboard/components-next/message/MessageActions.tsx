import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode, TouchEvent as ReactTouchEvent } from 'react';

import Icon from 'dashboard/components-next/icon/Icon';
import Dialog from 'dashboard/components-next/dialog/Dialog';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import { useAlert } from 'dashboard/composables/useAlert';
import { FOCUS_MESSAGE_PARAM } from 'dashboard/conversation/messageFocus';
import { copyImageToClipboard, copyRichTextToClipboard, copyTextToClipboard } from 'shared/helpers/clipboard';
import MessageFormatter, { toCopyText } from 'shared/helpers/MessageFormatter';
import { t } from '../../../i18n';
import { useMessageContext } from './provider';
import { ORIENTATION } from './constants';
import { singleImageUrl } from './helpers/attachments';
import MessageActionMenu from './MessageActionMenu';
import type { MessageActionMenuVariant } from './MessageActionMenu';
import {
    MESSAGE_ACTIONS,
    hasAnyMessageAction,
    rankMessageActions,
    messagePermalink,
    resolveMessageActions,
} from './helpers/messageActions';
import type { MessageActionDescriptor, MessageActionId } from './helpers/messageActions';
import { QUICK_REACTIONS } from './helpers/reactions';

// Vùng bong bóng kèm mọi cách mở thao tác trên tin: thanh rê chuột (cảm xúc,
// trả lời, ⋯), chuột phải, và nhấn giữ trên máy cảm ứng. Cả ba đọc chung danh
// sách ở helpers/messageActions.ts và cùng một MessageActionMenu.
//
// Máy không rê chuột được (điện thoại, máy tính bảng) không bao giờ thấy thanh
// rê chuột: nhấn giữ vào tin mở bottom sheet.
const HOVERLESS_POINTER_QUERY = '(hover: none)';

export const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

// Vuốt bong bóng sang phải để trả lời: qua ngưỡng thì rung nhẹ, nhả tay là trả lời.
// Chỉ nhận khi chiều ngang trội rõ so với chiều dọc, để cuộn danh sách không bị bắt nhầm.
const SWIPE_REPLY_THRESHOLD_PX = 56;
const SWIPE_REPLY_MAX_PX = 72;
const SWIPE_HORIZONTAL_DOMINANCE = 1.5;

function useHoverlessPointer(): boolean {
    const [isHoverless, setHoverless] = useState(
        () => window.matchMedia?.(HOVERLESS_POINTER_QUERY).matches ?? false,
    );

    useEffect(() => {
        const query = window.matchMedia?.(HOVERLESS_POINTER_QUERY);
        if (!query) return undefined;

        const onChange = (event: MediaQueryListEvent) => setHoverless(event.matches);
        setHoverless(query.matches);
        query.addEventListener('change', onChange);

        return () => query.removeEventListener('change', onChange);
    }, []);

    return isHoverless;
}

// Nhả tay sau khi nhấn giữ, trình duyệt vẫn có thể bắn click vào thứ đang nằm
// dưới ngón tay, tức mục của sheet vừa mở. Sau một lần nhấn giữ, `touchend`
// thường không còn huỷ được nên không chặn ở đó; click đầu tiên trước lần chạm
// mới thuộc về cử chỉ mở sheet và bị nuốt. Trả hàm gỡ bộ chặn.
function swallowReleaseClick(): () => void {
    const swallow = (event: Event) => {
        event.preventDefault();
        event.stopPropagation();
        release();
    };
    const release = () => {
        window.removeEventListener('click', swallow, true);
        window.removeEventListener('touchstart', release, true);
    };
    window.addEventListener('click', swallow, true);
    window.addEventListener('touchstart', release, true);

    return release;
}

// Bong bóng đã `select-none`, nhưng iOS nhấn giữ vào vùng không chọn được thì
// bôi đen luôn vùng chọn được bao quanh (cả danh sách tin) và hiện menu gốc
// Sao chép/Tra cứu. Chặn bôi đen trên toàn trang trong lúc ngón tay còn đặt
// trên tin. Trả hàm gỡ bộ chặn.
function blockTextSelection(): () => void {
    const preventSelection = (event: Event) => event.preventDefault();
    document.addEventListener('selectstart', preventSelection);

    return () => document.removeEventListener('selectstart', preventSelection);
}

// Người dùng đang bôi đen chữ trong tin thì chuột phải phải ra menu gốc của
// trình duyệt để chép đúng đoạn đã chọn.
function hasTextSelectionInside(element: HTMLElement): boolean {
    const selection = window.getSelection?.();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) return false;

    return element.contains(selection.anchorNode);
}

// Hộp xác nhận chỉ dựng khi cần: thanh hành động có ở MỌI tin, gắn sẵn một
// <dialog> cho mỗi bong bóng là phình DOM vô ích.
function ConfirmDialog({
    title,
    description,
    confirmLabel,
    onConfirm,
    onClose,
}: {
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => void;
    onClose: () => void;
}) {
    const dialogRef = useRef<DialogHandle>(null);

    useEffect(() => {
        dialogRef.current?.open();
    }, []);

    return (
        <Dialog
            ref={dialogRef}
            type="alert"
            title={title}
            description={description}
            confirmButtonLabel={confirmLabel}
            cancelButtonLabel={t('CONVERSATION.CONTEXT_MENU.DELETE_CONFIRMATION.CANCEL')}
            onConfirm={onConfirm}
            onClose={onClose}
        />
    );
}

interface OpenMenu {
    variant: MessageActionMenuVariant;
    anchor: { x: number; y: number };
    fromMoreButton: boolean;
}

// Thanh thao tác nằm giữa chiều cao bong bóng; bong bóng cao (thư email) thì
// đứng ở đầu và bám theo khi cuộn, để không trôi ra giữa vùng trống.
// Ô lưới album không có chỗ cho thanh nằm cạnh: `overlay` chỉ đặt nút ⋯ đè lên góc ảnh.
export type ActionBarPlacement = 'center' | 'top' | 'overlay';

export default function MessageActions({
    className = '',
    barPlacement = 'center',
    children,
}: {
    className?: string;
    barPlacement?: ActionBarPlacement;
    children: ReactNode;
}) {
    const {
        id,
        content,
        attachments,
        messageType,
        status,
        isPrivate,
        sourceLink,
        contentAttributes,
        inboxCapabilities,
        orientation,
        onToggleReaction,
        onDeleteMessage,
        onReplyTo,
        onForward,
        onCreateCannedResponse,
        onTranslate,
        onMakeSticker,
        onSnapshot,
        onSaveToNotebook,
        onTogglePin,
        isPinned,
    } = useMessageContext();
    const [isPickerOpen, setIsPickerOpen] = useState(false);
    const [isConfirmingDelete, setConfirmingDelete] = useState(false);
    const [openMenu, setOpenMenu] = useState<OpenMenu | null>(null);
    const isHoverlessPointer = useHoverlessPointer();
    const areaRef = useRef<HTMLDivElement>(null);
    const barRef = useRef<HTMLDivElement>(null);
    const moreButtonRef = useRef<HTMLButtonElement>(null);
    const longPressRef = useRef<{ timer: number; x: number; y: number; axis: 'x' | 'y' | null } | null>(null);
    const [swipeOffset, setSwipeOffset] = useState(0);
    const releaseClickGuardRef = useRef<(() => void) | null>(null);
    const releaseSelectionGuardRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        if (!isPickerOpen) return undefined;
        const onPointerDownOutside = (event: Event) => {
            if (barRef.current?.contains(event.target as Node)) return;
            setIsPickerOpen(false);
        };
        document.addEventListener('mousedown', onPointerDownOutside);

        return () => document.removeEventListener('mousedown', onPointerDownOutside);
    }, [isPickerOpen]);

    useEffect(
        () => () => {
            window.clearTimeout(longPressRef.current?.timer);
            releaseClickGuardRef.current?.();
            releaseSelectionGuardRef.current?.();
        },
        [],
    );

    const copyableImageUrl = singleImageUrl(attachments);
    const flags = resolveMessageActions({
        id,
        messageType,
        status,
        isPrivate,
        content,
        hasCopyableImage: Boolean(copyableImageUrl),
        hasSourceLink: Boolean(sourceLink),
        contentAttributes,
        inboxCapabilities,
        handlers: {
            reply: Boolean(onReplyTo),
            react: Boolean(onToggleReaction),
            delete: Boolean(onDeleteMessage),
            forward: Boolean(onForward),
            createCannedResponse: Boolean(onCreateCannedResponse),
            translate: Boolean(onTranslate),
            makeSticker: Boolean(onMakeSticker),
            snapshot: Boolean(onSnapshot),
            saveToNotebook: Boolean(onSaveToNotebook),
            pin: Boolean(onTogglePin),
        },
    });
    const hasMenuActions = MESSAGE_ACTIONS.some(action => flags[action.id]);
    const rankedActions = openMenu ? rankMessageActions(flags) : null;
    const hasActions = hasAnyMessageAction(flags);

    // Endpoint xoá là MỘT; kênh khai `outbound_recall` thì thu hồi cả hai đầu,
    // không khai thì chỉ xoá ở Yona — nhãn phải nói đúng việc sẽ xảy ra.
    const deleteLabel = flags.recall
        ? t('CONVERSATION.MESSAGE_ACTIONS.RECALL')
        : t('CONVERSATION.MESSAGE_ACTIONS.DELETE');
    // Thu hồi xoá tin ở CẢ hai đầu và không hoàn tác được — phải hỏi lại trước khi làm.
    const confirmTitle = flags.recall
        ? t('CONVERSATION.MESSAGE_ACTIONS.RECALL_CONFIRMATION.TITLE')
        : t('CONVERSATION.CONTEXT_MENU.DELETE_CONFIRMATION.TITLE');
    const confirmDescription = flags.recall
        ? t('CONVERSATION.MESSAGE_ACTIONS.RECALL_CONFIRMATION.MESSAGE')
        : t('CONVERSATION.CONTEXT_MENU.DELETE_CONFIRMATION.MESSAGE');

    const labelOf = (action: MessageActionDescriptor) => {
        if (action.id === 'delete') return deleteLabel;
        if (action.id === 'pin' && isPinned) return t('CONVERSATION.MESSAGE_ACTIONS.UNPIN');
        if (action.id === 'openSource') return t(action.labelKey, { name: sourceLink?.platform ?? '' });

        return t(action.labelKey);
    };

    const closeMenu = useCallback(() => {
        setOpenMenu(current => {
            if (current?.fromMoreButton) moreButtonRef.current?.focus();
            return null;
        });
    }, []);

    const copyWithNotice = (payload: string | { text: string; html: string }, successKey: string) => {
        (typeof payload === 'string' ? copyTextToClipboard(payload) : copyRichTextToClipboard(payload.text, payload.html))
            .then(() => useAlert(t(successKey)))
            .catch(() => useAlert(t('CONVERSATION.MESSAGE_ACTIONS.COPY_FAILED')));
    };

    const runAction = (actionId: MessageActionId) => {
        closeMenu();
        setIsPickerOpen(false);
        const handlers: Record<MessageActionId, () => void> = {
            reply: () => onReplyTo?.(),
            forward: () => onForward?.(),
            pin: () => onTogglePin?.(),
            saveToNotebook: () => onSaveToNotebook?.(),
            copy: () =>
                copyWithNotice(
                    { text: toCopyText(content), html: new MessageFormatter(content).formattedMessage },
                    'CONVERSATION.MESSAGE_ACTIONS.COPIED',
                ),
            copyImage: () => {
                if (!copyableImageUrl) return;
                copyImageToClipboard(copyableImageUrl)
                    .then(() => useAlert(t('CONVERSATION.CONTEXT_MENU.IMAGE_COPIED')))
                    .catch(() => useAlert(t('CONVERSATION.MESSAGE_ACTIONS.COPY_FAILED')));
            },
            copyLink: () =>
                copyWithNotice(
                    messagePermalink(window.location.href, id, FOCUS_MESSAGE_PARAM),
                    'CONVERSATION.CONTEXT_MENU.LINK_COPIED',
                ),
            openSource: () => {
                if (sourceLink) window.open(sourceLink.url, '_blank', 'noopener,noreferrer');
            },
            createCannedResponse: () => onCreateCannedResponse?.(),
            translate: () => onTranslate?.(),
            makeSticker: () => onMakeSticker?.(),
            snapshot: () => onSnapshot?.(),
            delete: () => setConfirmingDelete(true),
        };
        handlers[actionId]();
    };

    const openMenuAt = (variant: MessageActionMenuVariant, x: number, y: number, fromMoreButton = false) => {
        setIsPickerOpen(false);
        setOpenMenu({ variant, anchor: { x, y }, fromMoreButton });
    };

    const onContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
        if (!hasActions || !areaRef.current || hasTextSelectionInside(areaRef.current)) return;
        // Chuột phải trúng ảnh/video thì để menu gốc của trình duyệt (Sao chép/Lưu hình ảnh).
        if ((event.target as Element).closest?.('img, video')) return;
        event.preventDefault();
        openMenuAt(isHoverlessPointer ? 'sheet' : 'popover', event.clientX, event.clientY);
    };

    const cancelLongPress = () => {
        window.clearTimeout(longPressRef.current?.timer);
    };

    const onTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
        // Sheet render qua portal nhưng sự kiện React vẫn nổi lên đây: chỉ nhận cử chỉ bắt đầu trong bong bóng.
        if (!hasActions || event.touches.length !== 1 || !areaRef.current?.contains(event.target as Node)) return;
        const touch = event.touches[0];
        cancelLongPress();
        releaseSelectionGuardRef.current?.();
        releaseSelectionGuardRef.current = blockTextSelection();
        longPressRef.current = {
            x: touch.clientX,
            y: touch.clientY,
            axis: null,
            timer: window.setTimeout(() => {
                releaseClickGuardRef.current?.();
                releaseClickGuardRef.current = swallowReleaseClick();
                window.getSelection()?.removeAllRanges();
                navigator.vibrate?.(10);
                openMenuAt('sheet', touch.clientX, touch.clientY);
            }, LONG_PRESS_MS),
        };
    };

    const onTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
        const start = longPressRef.current;
        const touch = event.touches[0];
        if (!start || !touch) return;
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (Math.hypot(dx, dy) <= LONG_PRESS_MOVE_TOLERANCE_PX) return;
        cancelLongPress();

        start.axis ??= flags.reply && dx > Math.abs(dy) * SWIPE_HORIZONTAL_DOMINANCE ? 'x' : 'y';
        if (start.axis !== 'x') return;

        const offset = Math.min(Math.max(dx, 0), SWIPE_REPLY_MAX_PX);
        if (offset >= SWIPE_REPLY_THRESHOLD_PX && swipeOffset < SWIPE_REPLY_THRESHOLD_PX) navigator.vibrate?.(10);
        setSwipeOffset(offset);
    };

    const endGesture = () => {
        cancelLongPress();
        releaseSelectionGuardRef.current?.();
        releaseSelectionGuardRef.current = null;
        longPressRef.current = null;
        setSwipeOffset(0);
    };

    const onTouchEnd = () => {
        if (swipeOffset >= SWIPE_REPLY_THRESHOLD_PX) runAction('reply');
        endGesture();
    };

    const isOverlay = barPlacement === 'overlay';
    const isBarVisible = !isHoverlessPointer && (isOverlay ? hasMenuActions : flags.react || flags.reply || hasMenuActions);
    // Vùng bấm 32px (WCAG 2.2 Target Size tối thiểu 24px, chuột cần ít nhất 32px mới thoải mái).
    const barButtonClass =
        'size-8 grid place-content-center rounded-md text-n-slate-11 hover:text-n-slate-12 hover:bg-n-alpha-2 cursor-pointer transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-n-brand';
    const isBarPinned = isPickerOpen || (openMenu?.fromMoreButton ?? false);

    const bar = isBarVisible ? (
        <div
            ref={barRef}
            data-testid="message-action-bar"
            className={`flex shrink-0 items-center gap-0.5 transition-opacity duration-150 ${
                isOverlay
                    ? `absolute top-1 right-1 z-10 rounded-md bg-n-solid-2 shadow-sm ${isBarPinned ? 'opacity-100' : 'opacity-0 focus-within:opacity-100 group-hover/tile:opacity-100'}`
                    : `relative ${barPlacement === 'top' ? 'self-start sticky top-2 z-10' : 'self-center'} ${
                          isBarPinned ? 'opacity-100' : 'opacity-0 focus-within:opacity-100 group-hover/message:opacity-100'
                      } ${orientation === ORIENTATION.RIGHT ? 'me-1' : 'ms-1'}`
            }`}
        >
            {flags.react && !isOverlay ? (
                <button
                    type="button"
                    className={barButtonClass}
                    title={t('CONVERSATION.MESSAGE_ACTIONS.REACT')}
                    aria-label={t('CONVERSATION.MESSAGE_ACTIONS.REACT')}
                    aria-expanded={isPickerOpen}
                    onClick={() => setIsPickerOpen(open => !open)}
                >
                    <Icon icon="i-lucide-smile-plus" className="size-4" />
                </button>
            ) : null}
            {flags.reply && !isOverlay ? (
                <button
                    type="button"
                    className={barButtonClass}
                    title={t('CONVERSATION.MESSAGE_ACTIONS.REPLY')}
                    aria-label={t('CONVERSATION.MESSAGE_ACTIONS.REPLY')}
                    onClick={() => runAction('reply')}
                >
                    <Icon icon="i-lucide-reply" className="size-4" />
                </button>
            ) : null}
            {hasMenuActions ? (
                <button
                    ref={moreButtonRef}
                    type="button"
                    className={barButtonClass}
                    title={t('CONVERSATION.MESSAGE_ACTIONS.MORE')}
                    aria-label={t('CONVERSATION.MESSAGE_ACTIONS.MORE')}
                    aria-haspopup="menu"
                    aria-expanded={openMenu !== null}
                    onClick={event => {
                        if (openMenu) {
                            closeMenu();
                            return;
                        }
                        const rect = event.currentTarget.getBoundingClientRect();
                        openMenuAt('popover', rect.left, rect.bottom + 4, true);
                    }}
                >
                    <Icon icon="i-lucide-ellipsis" className="size-4" />
                </button>
            ) : null}
            {isPickerOpen ? (
                <div
                    role="group"
                    aria-label={t('CONVERSATION.MESSAGE_ACTIONS.REACT')}
                    className={`absolute bottom-9 z-20 flex items-center gap-0.5 p-1 rounded-full border border-n-weak bg-n-solid-2 shadow-md ${
                        orientation === ORIENTATION.RIGHT ? 'ltr:right-0 rtl:left-0' : 'ltr:left-0 rtl:right-0'
                    }`}
                >
                    {QUICK_REACTIONS.map(emoji => (
                        <button
                            key={emoji}
                            type="button"
                            aria-label={emoji}
                            className="size-8 grid place-content-center rounded-full hover:bg-n-alpha-2 cursor-pointer transition-transform duration-150 hover:scale-110"
                            onClick={() => {
                                onToggleReaction?.(emoji);
                                setIsPickerOpen(false);
                            }}
                        >
                            {emoji}
                        </button>
                    ))}
                </div>
            ) : null}
        </div>
    ) : null;

    return (
        <div
            ref={areaRef}
            className={`${className} relative ${isHoverlessPointer && hasActions ? 'select-none touch-pan-y [-webkit-touch-callout:none]' : ''} ${
                swipeOffset > 0 ? '' : 'transition-transform duration-200'
            }`.trim()}
            style={swipeOffset > 0 ? { transform: `translateX(${swipeOffset}px)` } : undefined}
            onContextMenu={onContextMenu}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onTouchCancel={endGesture}
        >
            {swipeOffset > 0 ? (
                <span
                    aria-hidden="true"
                    style={{ opacity: Math.min(swipeOffset / SWIPE_REPLY_THRESHOLD_PX, 1) }}
                    className={`absolute top-1/2 -translate-y-1/2 right-full me-2 size-8 grid place-content-center rounded-full ${
                        swipeOffset >= SWIPE_REPLY_THRESHOLD_PX ? 'bg-n-brand text-white' : 'bg-n-alpha-2 text-n-slate-11'
                    }`}
                >
                    <Icon icon="i-lucide-reply" className="size-4" />
                </span>
            ) : null}
            {orientation === ORIENTATION.RIGHT ? bar : null}
            {children}
            {orientation === ORIENTATION.LEFT ? bar : null}
            {openMenu && rankedActions ? (
                <MessageActionMenu
                    variant={openMenu.variant}
                    anchor={openMenu.anchor}
                    primary={rankedActions.primary}
                    more={rankedActions.more}
                    labelOf={labelOf}
                    reactions={(openMenu.variant === 'sheet' || isOverlay) && flags.react ? QUICK_REACTIONS : []}
                    onReact={emoji => {
                        closeMenu();
                        onToggleReaction?.(emoji);
                    }}
                    onSelect={runAction}
                    onClose={closeMenu}
                />
            ) : null}
            {isConfirmingDelete ? (
                <ConfirmDialog
                    title={confirmTitle}
                    description={confirmDescription}
                    confirmLabel={deleteLabel}
                    onConfirm={() => {
                        setConfirmingDelete(false);
                        onDeleteMessage?.();
                    }}
                    onClose={() => setConfirmingDelete(false)}
                />
            ) : null}
        </div>
    );
}
