import { inboxSupports } from 'shared/composables/useInboxCapabilities';

import { MESSAGE_STATUS, MESSAGE_TYPES } from '../constants';

// Nguồn duy nhất cho thao tác trên một tin: cờ nào bật (theo NĂNG LỰC KÊNH của
// inbox, trạng thái tin và handler nơi dựng có truyền hay không) và danh sách
// thao tác theo nhóm. Thanh rê chuột, menu ⋯/chuột phải và bottom sheet trên
// điện thoại cùng đọc từ đây. Thêm thao tác mới = một cờ + một dòng trong
// MESSAGE_ACTIONS + một handler ở MessageActions.

export interface MessageActionHandlers {
    reply: boolean;
    react: boolean;
    delete: boolean;
    forward: boolean;
    createCannedResponse?: boolean;
    translate?: boolean;
    makeSticker?: boolean;
    snapshot?: boolean;
    saveToNotebook?: boolean;
    pin?: boolean;
}

export interface MessageActionInput {
    id: number;
    messageType: number;
    status: string | null;
    isPrivate: boolean;
    content?: string | null;
    // Tin có đúng một ảnh sao chép được (lưới nhiều ảnh dùng menu gốc của từng ảnh).
    hasCopyableImage?: boolean;
    // Kênh khai được đường mở tin tại nền tảng gốc (thư trong Gmail…).
    hasSourceLink?: boolean;
    contentAttributes: Record<string, unknown>;
    inboxCapabilities: readonly string[];
    // Nơi dựng bong bóng có truyền handler cho hành động đó hay không.
    handlers: MessageActionHandlers;
}

export interface MessageActionFlags {
    reply: boolean;
    react: boolean;
    delete: boolean;
    // Chuyển tiếp không gate theo kênh nguồn: năng lực nằm ở hộp thư đích, lõi
    // quyết cho từng đích khi agent chọn.
    forward: boolean;
    copy: boolean;
    copyImage: boolean;
    copyLink: boolean;
    openSource: boolean;
    createCannedResponse: boolean;
    translate: boolean;
    // Ảnh duy nhất của tin (cả sticker người khác gửi) thành sticker của mình.
    makeSticker: boolean;
    // Vẽ tin này cùng vài tin liền sau thành ảnh để gửi đi nơi khác.
    snapshot: boolean;
    // Lưu tin thành ghi chú trong sổ tay; ghim tin ở đầu hội thoại (cũng là một ghi chú).
    saveToNotebook: boolean;
    pin: boolean;
    // Kênh thu hồi được ở cả hai đầu → nút xoá mang nhãn "thu hồi".
    recall: boolean;
}

export type MessageActionId = 'reply' | 'forward' | 'pin' | 'saveToNotebook' | 'copy' | 'copyImage' | 'copyLink' | 'openSource' | 'createCannedResponse' | 'translate' | 'makeSticker' | 'snapshot' | 'delete';

export type MessageActionGroup = 'respond' | 'content' | 'danger';

export interface MessageActionDescriptor {
    id: MessageActionId;
    group: MessageActionGroup;
    icon: string;
    // Nhãn của "xoá" (theo cờ recall) và "ghim" (theo tin đã ghim chưa) tính ở nơi vẽ.
    labelKey: string;
}

// Thứ tự trong mảng là thứ tự ưu tiên khi người dùng chưa có thói quen; nhóm `danger` luôn cuối, chữ đỏ.
export const MESSAGE_ACTIONS: readonly MessageActionDescriptor[] = [
    { id: 'reply', group: 'respond', icon: 'i-lucide-reply', labelKey: 'CONVERSATION.MESSAGE_ACTIONS.REPLY' },
    { id: 'copy', group: 'content', icon: 'i-lucide-copy', labelKey: 'CONVERSATION.CONTEXT_MENU.COPY' },
    { id: 'saveToNotebook', group: 'content', icon: 'i-lucide-notebook-pen', labelKey: 'CONVERSATION.MESSAGE_ACTIONS.SAVE_TO_NOTEBOOK' },
    { id: 'pin', group: 'content', icon: 'i-lucide-pin', labelKey: 'CONVERSATION.MESSAGE_ACTIONS.PIN' },
    { id: 'forward', group: 'respond', icon: 'i-lucide-forward', labelKey: 'CONVERSATION.MESSAGE_ACTIONS.FORWARD' },
    { id: 'copyImage', group: 'content', icon: 'i-lucide-image', labelKey: 'CONVERSATION.CONTEXT_MENU.COPY_IMAGE' },
    { id: 'copyLink', group: 'content', icon: 'i-lucide-link', labelKey: 'CONVERSATION.CONTEXT_MENU.COPY_PERMALINK' },
    { id: 'openSource', group: 'content', icon: 'i-lucide-external-link', labelKey: 'CONVERSATION.CONTEXT_MENU.OPEN_IN_SOURCE' },
    {
        id: 'createCannedResponse',
        group: 'content',
        icon: 'i-lucide-message-square-quote',
        labelKey: 'CONVERSATION.CONTEXT_MENU.CREATE_A_CANNED_RESPONSE',
    },
    { id: 'translate', group: 'content', icon: 'i-lucide-languages', labelKey: 'CONVERSATION.CONTEXT_MENU.TRANSLATE' },
    { id: 'makeSticker', group: 'content', icon: 'i-lucide-sticker', labelKey: 'CONVERSATION.MESSAGE_ACTIONS.MAKE_STICKER' },
    { id: 'snapshot', group: 'content', icon: 'i-lucide-camera', labelKey: 'CONVERSATION.MESSAGE_ACTIONS.SNAPSHOT' },
    { id: 'delete', group: 'danger', icon: 'i-lucide-trash-2', labelKey: 'CONVERSATION.MESSAGE_ACTIONS.DELETE' },
];

// Tin đã gửi xong của cuộc trò chuyện (không phải ghi chú, hoạt động, tin đang chờ).
const CHAT_MESSAGE_TYPES: number[] = [MESSAGE_TYPES.INCOMING, MESSAGE_TYPES.OUTGOING];

const UNSETTLED_STATUSES: Array<string | null> = [MESSAGE_STATUS.FAILED, MESSAGE_STATUS.PROGRESS];

export function resolveMessageActions({
    id,
    messageType,
    status,
    isPrivate,
    content = null,
    hasCopyableImage = false,
    hasSourceLink = false,
    contentAttributes,
    inboxCapabilities,
    handlers,
}: MessageActionInput): MessageActionFlags {
    const inbox = { capabilities: inboxCapabilities };
    const isDeleted = Boolean(contentAttributes.deleted);
    const isSettledChatMessage =
        !isDeleted &&
        !isPrivate &&
        id > 0 &&
        CHAT_MESSAGE_TYPES.includes(messageType) &&
        !UNSETTLED_STATUSES.includes(status);
    const hasText = !isDeleted && Boolean(content?.trim());

    return {
        reply: handlers.reply && inboxSupports(inbox, 'outbound_reply_to') && isSettledChatMessage,
        react: handlers.react && inboxSupports(inbox, 'outbound_reaction') && !isDeleted,
        delete: handlers.delete && !isDeleted && messageType === MESSAGE_TYPES.OUTGOING,
        forward: handlers.forward && isSettledChatMessage,
        copy: hasText,
        copyImage: !isDeleted && hasCopyableImage,
        copyLink: !isDeleted && id > 0,
        openSource: !isDeleted && hasSourceLink,
        createCannedResponse: Boolean(handlers.createCannedResponse) && hasText,
        translate: Boolean(handlers.translate) && hasText && id > 0 && messageType !== MESSAGE_TYPES.ACTIVITY,
        makeSticker: Boolean(handlers.makeSticker) && !isDeleted && hasCopyableImage && id > 0,
        snapshot: Boolean(handlers.snapshot) && isSettledChatMessage,
        saveToNotebook: Boolean(handlers.saveToNotebook) && isSettledChatMessage,
        pin: Boolean(handlers.pin) && isSettledChatMessage,
        recall: inboxSupports(inbox, 'outbound_recall'),
    };
}

// Menu chỉ hiện vài thao tác hay dùng nhất của người này; còn lại nằm sau "Thêm" (xoá/thu hồi luôn ở cuối
// phần đó). Cùng số lần dùng thì giữ thứ tự ưu tiên của MESSAGE_ACTIONS.
export const PRIMARY_ACTION_COUNT = 4;

export interface RankedMessageActions {
    primary: MessageActionDescriptor[];
    more: MessageActionDescriptor[][];
}

export function rankMessageActions(flags: MessageActionFlags, usage: Partial<Record<MessageActionId, number>>): RankedMessageActions {
    const visible = MESSAGE_ACTIONS.filter(action => flags[action.id]);
    const ranked = visible
        .filter(action => action.group !== 'danger')
        .map((action, order) => ({ action, order, uses: usage[action.id] ?? 0 }))
        .sort((first, second) => second.uses - first.uses || first.order - second.order)
        .map(({ action }) => action);
    const danger = visible.filter(action => action.group === 'danger');

    return {
        primary: ranked.slice(0, PRIMARY_ACTION_COUNT),
        more: [ranked.slice(PRIMARY_ACTION_COUNT), danger].filter(items => items.length > 0),
    };
}

export function hasAnyMessageAction(flags: MessageActionFlags): boolean {
    return flags.react || MESSAGE_ACTIONS.some(action => flags[action.id]);
}

// Liên kết mở hội thoại đang xem tại đúng tin này (cùng tham số tìm kiếm dùng).
export function messagePermalink(currentUrl: string, messageId: number, paramName: string): string {
    const url = new URL(currentUrl);
    url.search = '';
    url.hash = '';
    url.searchParams.set(paramName, String(messageId));

    return url.toString();
}
