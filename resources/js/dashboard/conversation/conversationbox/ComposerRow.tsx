import { useLayoutEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { ICONS } from 'dashboard/icons';

import NextButton from 'dashboard/components-next/button/Button';
import EmojiIconPicker from 'dashboard/components-next/emoji-icon-picker/EmojiIconPicker';
import type { PickerSelection } from 'dashboard/components-next/emoji-icon-picker/EmojiIconPicker';
import Popover from 'dashboard/components-next/popover/Popover';
import StickerPicker from 'dashboard/components-next/sticker-picker/StickerPicker';
import SendCardMenu, {
    CARD_KINDS,
    cardKindTitle,
    type SendCardMenuHandle,
    type SendCardTarget,
} from 'dashboard/conversation/composer/SendCardMenu/SendCardMenu';
import type { StickerBrowseParams, StickerBrowseResult, StickerItem } from 'dashboard/conversation/stickerApi';
import { ALLOWED_FILE_TYPES } from 'shared/constants/messages';
import { t } from '../../../i18n';

// Ô soạn một hàng: (+) | ô gõ | emoji | sticker | mic | gửi, mọi nút tròn. Việc ít dùng (tệp, thẻ,
// câu trả lời mẫu, chữ ký, trích thư) nằm trong menu (+). Khung soạn tự quyết nguồn dữ liệu và việc
// gửi; hàng này chỉ vẽ nút + bảng chọn.
const NOTE_SEND_ICON = 'i-lucide-lock';
// Button gốc bo rounded-lg; ô soạn dùng nút tròn.
const ROUND_BUTTON_CLASS = '!rounded-full';
const CANNED_RESPONSE_TRIGGER = '/';
// Khoảng cách giữa ô gõ và cụm nút hai bên.
const ACTIONS_GAP_PX = 4;

export interface ReplyStickerPicker {
    loadStickers: (params: StickerBrowseParams) => Promise<StickerBrowseResult>;
    onSelect: (sticker: StickerItem) => void;
}

interface ComposerMenuItem {
    key: string;
    icon: string;
    label: string;
    isActive?: boolean;
    onSelect: () => void;
}

interface ComposerRowProps {
    // Ô gõ tin, đặt giữa các nút.
    children: ReactNode;
    isNote: boolean;
    isEditorDisabled: boolean;
    showAudioRecorder: boolean;
    // Đang xin quyền micro hoặc đang ghi: nút mic khoá tới khi dừng/huỷ.
    isAudioRecording?: boolean;
    onStartAudioRecording?: () => void;
    enableMultipleFileUpload?: boolean;
    isSendDisabled: boolean;
    sendButtonText: string;
    showSignatureToggle: boolean;
    sendWithSignature: boolean;
    showQuotedReplyToggle?: boolean;
    quotedReplyEnabled?: boolean;
    onToggleQuotedReply?: () => void;
    onSend: () => void;
    onFileUpload: (file: File) => void;
    onToggleSignature: () => void;
    onInsertText: (text: string) => void;
    // null = kênh không gửi được sticker hoặc đang ở Lưu ý riêng: không có nút.
    stickerPicker?: ReplyStickerPicker | null;
    // null = đang ở Lưu ý riêng: thẻ chỉ gửi cho khách.
    sendCard?: SendCardTarget | null;
}

function ComposerMenu({ items }: { items: ComposerMenuItem[] }) {
    return (
        <Popover
            align="start"
            // Menu (+) luôn mở sát nút (lật lên trên vì nút nằm đáy màn hình), không bật thành hộp thoại giữa màn trên điện thoại.
            disableMobileView
            trigger={() => (
                <NextButton type="button" title={t('CONVERSATION.REPLYBOX.MORE_ACTIONS')} icon={ICONS.add} slate ghost sm className={ROUND_BUTTON_CLASS} />
            )}
            content={({ hide }) => (
                <div role="menu" className="flex w-60 flex-col p-1">
                    {items.map(item => (
                        <button
                            key={item.key}
                            type="button"
                            role={item.isActive === undefined ? 'menuitem' : 'menuitemcheckbox'}
                            aria-checked={item.isActive}
                            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-sm text-n-slate-12 hover:bg-n-alpha-2"
                            onClick={() => {
                                hide();
                                item.onSelect();
                            }}
                        >
                            <span className={`${item.icon} size-4 flex-none text-n-slate-11`} aria-hidden="true" />
                            <span className="flex-1">{item.label}</span>
                            {item.isActive ? (
                                <span className="i-lucide-check size-4 flex-none text-n-blue-11" aria-hidden="true" />
                            ) : null}
                        </button>
                    ))}
                </div>
            )}
        />
    );
}

export default function ComposerRow({
    children,
    isNote,
    isEditorDisabled,
    showAudioRecorder,
    isAudioRecording = false,
    onStartAudioRecording,
    enableMultipleFileUpload = true,
    isSendDisabled,
    sendButtonText,
    showSignatureToggle,
    sendWithSignature,
    showQuotedReplyToggle = false,
    quotedReplyEnabled = false,
    onToggleQuotedReply,
    onSend,
    onFileUpload,
    onToggleSignature,
    onInsertText,
    stickerPicker = null,
    sendCard = null,
}: ComposerRowProps) {
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const emojiButtonRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const sendCardRef = useRef<SendCardMenuHandle>(null);
    const rowRef = useRef<HTMLDivElement>(null);
    const leadingRef = useRef<HTMLDivElement>(null);
    const trailingRef = useRef<HTMLDivElement>(null);

    const showRecorderButton = !isEditorDisabled && showAudioRecorder && Boolean(onStartAudioRecording);

    const menuItems: ComposerMenuItem[] = isEditorDisabled
        ? []
        : [
              {
                  key: 'attach',
                  icon: ICONS.attach,
                  label: t('CONVERSATION.REPLYBOX.TIP_ATTACH_ICON'),
                  onSelect: () => fileInputRef.current?.click(),
              },
              ...(sendCard
                  ? CARD_KINDS.map(card => ({
                        key: `card-${card.kind}`,
                        icon: card.icon,
                        label: cardKindTitle(card.kind),
                        onSelect: () => sendCardRef.current?.open(card.kind),
                    }))
                  : []),
              {
                  key: 'canned',
                  icon: 'i-lucide-message-square-quote',
                  label: t('CONVERSATION.REPLYBOX.CANNED_RESPONSES'),
                  onSelect: () => onInsertText(CANNED_RESPONSE_TRIGGER),
              },
              ...(showSignatureToggle
                  ? [
                        {
                            key: 'signature',
                            icon: ICONS.signature,
                            label: t('CONVERSATION.FOOTER.MESSAGE_SIGN_TOOLTIP'),
                            isActive: sendWithSignature,
                            onSelect: onToggleSignature,
                        },
                    ]
                  : []),
              ...(showQuotedReplyToggle && onToggleQuotedReply
                  ? [
                        {
                            key: 'quoted-reply',
                            icon: ICONS.quote,
                            label: t('CONVERSATION.REPLYBOX.QUOTED_REPLY.LABEL'),
                            isActive: quotedReplyEnabled,
                            onSelect: onToggleQuotedReply,
                        },
                    ]
                  : []),
          ];

    const hasMenu = menuItems.length > 0;

    // Cụm nút nằm cố định ở đáy hàng; ô gõ chừa lề đúng bằng bề rộng từng cụm. Đổi giữa một hàng và
    // khung soạn lớn chỉ là đổi lề (CSS chạy hiệu ứng được), nên chữ và nút trượt mượt, không giật.
    useLayoutEffect(() => {
        const row = rowRef.current;
        if (!row) return undefined;

        const spaceFor = (group: HTMLDivElement | null) =>
            group && group.offsetWidth > 0 ? `${group.offsetWidth + ACTIONS_GAP_PX}px` : '0px';
        const syncActionSpaces = () => {
            row.style.setProperty('--composer-leading-space', spaceFor(leadingRef.current));
            row.style.setProperty('--composer-trailing-space', spaceFor(trailingRef.current));
        };

        syncActionSpaces();
        const resizes = new ResizeObserver(syncActionSpaces);
        [leadingRef.current, trailingRef.current].forEach(group => group && resizes.observe(group));
        return () => resizes.disconnect();
    }, [hasMenu]);

    const handleEmojiSelect = (selection: PickerSelection) => {
        if (selection.type === 'emoji') {
            onInsertText(selection.value);
        }
        setShowEmojiPicker(false);
    };

    const handleFilesChosen = (event: ChangeEvent<HTMLInputElement>) => {
        Array.from(event.target.files ?? []).forEach(onFileUpload);
        event.target.value = '';
    };

    return (
        <div ref={rowRef} className={`composer-row relative py-2 ${isNote ? 'is-note-mode' : ''}`}>
            {hasMenu ? (
                <div
                    ref={leadingRef}
                    className="composer-row__actions absolute bottom-2 start-0 flex min-h-[var(--editor-min-allowed,2rem)] items-center"
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        hidden
                        accept={ALLOWED_FILE_TYPES}
                        multiple={enableMultipleFileUpload}
                        onChange={handleFilesChosen}
                    />
                    <ComposerMenu items={menuItems} />
                </div>
            ) : null}
            <div className="composer-row__editor min-w-0">{children}</div>
            <div
                ref={trailingRef}
                className="composer-row__actions absolute bottom-2 end-0 flex min-h-[var(--editor-min-allowed,2rem)] items-center gap-1"
            >
                {!isEditorDisabled ? (
                    <div ref={emojiButtonRef} className="flex">
                        <NextButton
                            type="button"
                            title={t('CONVERSATION.REPLYBOX.TIP_EMOJI_ICON')}
                            icon={ICONS.emoji}
                            slate
                            ghost
                            sm
                            className={ROUND_BUTTON_CLASS}
                            onClick={() => setShowEmojiPicker(open => !open)}
                        />
                    </div>
                ) : null}
                {stickerPicker && !isEditorDisabled ? (
                    <Popover
                        align="end"
                        trigger={() => (
                            <NextButton
                                type="button"
                                title={t('CONVERSATION.REPLYBOX.TIP_STICKER_ICON')}
                                icon={ICONS.sticker}
                                slate
                                ghost
                                sm
                                className={ROUND_BUTTON_CLASS}
                            />
                        )}
                        content={({ hide }) => (
                            <StickerPicker
                                loadStickers={stickerPicker.loadStickers}
                                onSelect={sticker => {
                                    hide();
                                    stickerPicker.onSelect(sticker);
                                }}
                            />
                        )}
                    />
                ) : null}
                {showRecorderButton ? (
                    <NextButton
                        type="button"
                        title={t('CONVERSATION.REPLYBOX.TIP_AUDIORECORDER_ICON')}
                        icon={ICONS.microphone}
                        slate
                        ghost
                        sm
                        className={ROUND_BUTTON_CLASS}
                        disabled={isAudioRecording}
                        aria-pressed={isAudioRecording}
                        onClick={onStartAudioRecording}
                    />
                ) : null}
                <NextButton
                    type="submit"
                    title={sendButtonText}
                    aria-label={sendButtonText}
                    icon={isNote ? NOTE_SEND_ICON : ICONS.sendHorizontal}
                    sm
                    color="blue"
                    className={ROUND_BUTTON_CLASS}
                    disabled={isSendDisabled}
                    onClick={onSend}
                />
            </div>
            {sendCard ? <SendCardMenu ref={sendCardRef} {...sendCard} /> : null}
            {showEmojiPicker ? (
                <EmojiIconPicker
                    mode="emoji"
                    anchorRef={emojiButtonRef}
                    onSelect={handleEmojiSelect}
                    onClose={() => setShowEmojiPicker(false)}
                />
            ) : null}
        </div>
    );
}
