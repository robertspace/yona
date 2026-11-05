import type { UISettings } from 'dashboard/composables/useUISettings';

// Vị trí hộp báo tin mới trong trang, lưu theo người dùng ở ui_settings.
export const MESSAGE_TOAST_POSITION_KEY = 'message_toast_position';

const MESSAGE_TOAST_CORNERS = ['top-right', 'bottom-right', 'bottom-left', 'top-left'] as const;

// "off" tắt hẳn hộp báo trong trang; thông báo đẩy của hệ điều hành không đổi.
export const MESSAGE_TOAST_POSITIONS = [...MESSAGE_TOAST_CORNERS, 'off'] as const;

type MessageToastCorner = (typeof MESSAGE_TOAST_CORNERS)[number];
export type MessageToastPosition = (typeof MESSAGE_TOAST_POSITIONS)[number];

const DEFAULT_POSITION: MessageToastPosition = 'top-right';

export const MESSAGE_TOAST_POSITION_CLASSES: Record<MessageToastCorner, string> = {
    'top-right': 'top-4 end-4 flex-col',
    'bottom-right': 'bottom-4 end-4 flex-col-reverse',
    'bottom-left': 'bottom-4 start-4 flex-col-reverse',
    'top-left': 'top-4 start-4 flex-col',
};

export function messageToastPositionOf(uiSettings: UISettings | undefined): MessageToastPosition {
    const saved = uiSettings?.[MESSAGE_TOAST_POSITION_KEY];
    return MESSAGE_TOAST_POSITIONS.includes(saved as MessageToastPosition) ? (saved as MessageToastPosition) : DEFAULT_POSITION;
}
