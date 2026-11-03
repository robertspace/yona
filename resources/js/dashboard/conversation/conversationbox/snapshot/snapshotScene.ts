import { resolveMessageSender, messageSenderKey } from 'dashboard/components-next/message/helpers/senderIdentity';
import type { ConversationSenderIdentity } from 'dashboard/components-next/message/SenderIdentityContext';
import { ATTACHMENT_TYPES, CONTENT_TYPES } from 'dashboard/components-next/message/constants';
import { conversationAvatar } from 'shared/avatar/avatarSeed';
import { dateFormat } from 'shared/helpers/timeHelper';
import { t } from '../../../../i18n';
import { MESSAGE_TYPES } from '../../constants';
import type { Conversation, ConversationMessage } from '../../types';
import { snapshotText } from './chatSnapshot';
import type { SnapshotEntry, SnapshotScene } from './chatSnapshot';

export const MIN_SNAPSHOT_MESSAGES = 1;
export const MAX_SNAPSHOT_MESSAGES = 30;
export const DEFAULT_SNAPSHOT_MESSAGES = 6;

const SNAPSHOT_TYPES: number[] = [MESSAGE_TYPES.INCOMING, MESSAGE_TYPES.OUTGOING, MESSAGE_TYPES.TEMPLATE];

interface Attachment {
    file_type?: string;
    data_url?: string | null;
    thumb_url?: string | null;
    filename?: string | null;
    fallback_title?: string | null;
}

export function isSnapshotMessage(message: ConversationMessage): boolean {
    return SNAPSHOT_TYPES.includes(message.message_type) && !message.private && !message.content_attributes?.deleted && message.id > 0;
}

/**
 * Các tin đưa vào ảnh: bắt đầu từ tin được chọn và đi tiếp về sau; hết tin phía sau
 * thì lấy thêm tin phía trước cho đủ số đã chọn.
 */
export function pickSnapshotMessages(messages: ConversationMessage[], anchorId: number, count: number): ConversationMessage[] {
    const chat = messages.filter(isSnapshotMessage);
    const anchorIndex = Math.max(0, chat.findIndex(message => message.id === anchorId));
    const end = Math.min(chat.length, anchorIndex + count);
    const start = Math.max(0, end - count);

    return chat.slice(start, end);
}

export function availableSnapshotCount(messages: ConversationMessage[]): number {
    return Math.min(MAX_SNAPSHOT_MESSAGES, messages.filter(isSnapshotMessage).length);
}

function entryOf(message: ConversationMessage, identity: ConversationSenderIdentity | null): SnapshotEntry {
    const sender = resolveMessageSender(message, identity);
    const attachments = (message.attachments ?? []) as Attachment[];
    const isSticker = message.content_type === CONTENT_TYPES.STICKER && attachments.length > 0;
    const images = attachments.filter(attachment => attachment.file_type === ATTACHMENT_TYPES.IMAGE);
    const files = attachments.filter(attachment => attachment.file_type !== ATTACHMENT_TYPES.IMAGE);

    return {
        side: message.message_type === MESSAGE_TYPES.INCOMING ? 'left' : 'right',
        senderKey: `${message.message_type === MESSAGE_TYPES.INCOMING ? 'in' : 'out'}:${messageSenderKey(message) ?? ''}`,
        senderName: sender.name,
        avatarSrc: sender.src,
        avatarSeed: sender.seed,
        text: isSticker ? '' : snapshotText(message.content),
        imageUrls: images.map(image => image.data_url || image.thumb_url || '').filter(Boolean),
        isSticker,
        fileNames: files.map(file => file.filename || file.fallback_title || t('CONVERSATION.SNAPSHOT.FILE')),
        createdAt: message.created_at,
    };
}

// Ẩn danh: mỗi người bên trái thành "Người 1, 2…" theo thứ tự xuất hiện, avatar hình khối không gắn với ai.
function anonymized(entries: SnapshotEntry[]): SnapshotEntry[] {
    const labels = new Map<string, string>();

    return entries.map(entry => {
        if (entry.side === 'right') return entry;
        if (!labels.has(entry.senderKey)) labels.set(entry.senderKey, t('CONVERSATION.SNAPSHOT.PERSON', { number: labels.size + 1 }));
        const label = labels.get(entry.senderKey)!;

        return { ...entry, senderName: label, avatarSrc: '', avatarSeed: `snapshot:${label}` };
    });
}

export function buildSnapshotScene({
    conversation,
    messages,
    identity,
    channelName,
    hideIdentities,
}: {
    conversation: Conversation;
    messages: ConversationMessage[];
    identity: ConversationSenderIdentity | null;
    channelName: string;
    hideIdentities: boolean;
}): SnapshotScene {
    const rawEntries = messages.map(message => entryOf(message, identity));
    const entries = hideIdentities ? anonymized(rawEntries) : rawEntries;
    const leftSenders = new Set(entries.filter(entry => entry.side === 'left').map(entry => entry.senderKey));
    const contact = conversation.meta.sender;
    const avatar = conversationAvatar(conversation.group, contact?.id ?? 0, contact?.thumbnail);
    const firstAt = messages[0]?.created_at;
    const date = firstAt ? dateFormat(firstAt, 'd MMM yyyy') : '';

    return {
        title: hideIdentities ? t('CONVERSATION.SNAPSHOT.HIDDEN_TITLE') : conversation.group?.name || contact?.name || '',
        subtitle: [hideIdentities ? '' : channelName, date].filter(Boolean).join(' · '),
        avatarSrc: hideIdentities ? '' : avatar.src,
        avatarSeed: hideIdentities ? 'snapshot:conversation' : avatar.seed,
        showSenderNames: Boolean(conversation.group) || leftSenders.size > 1,
        entries,
        footer: t('CONVERSATION.SNAPSHOT.FOOTER'),
        imageFallback: t('CONVERSATION.SNAPSHOT.IMAGE'),
    };
}
