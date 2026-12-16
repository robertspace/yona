import type { ConversationMessage } from 'dashboard/conversation/types';

import { ATTACHMENT_TYPES, MESSAGE_STATUS } from '../constants';
import { messageSenderKey } from './senderIdentity';

// Album của kênh gửi từng ảnh thành một tin (`content_attributes.media_group`): các tin
// liền nhau cùng mã nhóm, cùng người gửi đứng chung một mục trong dòng hội thoại.

const GRID_MEDIA_TYPES: string[] = [ATTACHMENT_TYPES.IMAGE, ATTACHMENT_TYPES.VIDEO];

export interface MessageEntry {
    lead: ConversationMessage;
    // Chỉ có khi mục là album từ hai tin trở lên, theo thứ tự ảnh của người gửi.
    album: ConversationMessage[] | null;
    members: ConversationMessage[];
}

interface MediaGroup {
    id: string;
    index: number;
}

function readMediaGroup(message: ConversationMessage): MediaGroup | null {
    const group = message.content_attributes?.media_group as { id?: unknown; index?: unknown } | undefined;

    return group?.id ? { id: String(group.id), index: Number(group.index) || 0 } : null;
}

// Tin đã thu hồi, gửi lỗi hay không còn đúng một ảnh/video thì đứng riêng như mọi tin.
function albumKey(message: ConversationMessage): string | null {
    const group = readMediaGroup(message);
    const attachments = (message.attachments ?? []) as unknown as Array<{ file_type?: string }>;
    const isGridTile =
        attachments.length === 1 && GRID_MEDIA_TYPES.includes(attachments[0].file_type ?? '');

    if (!group || !isGridTile || message.content_attributes?.deleted || message.status === MESSAGE_STATUS.FAILED) {
        return null;
    }

    return `${group.id}:${message.message_type}:${messageSenderKey(message) ?? ''}`;
}

export function groupMediaAlbums(messages: readonly ConversationMessage[]): MessageEntry[] {
    const runs: Array<{ key: string | null; members: ConversationMessage[] }> = [];

    messages.forEach(message => {
        const key = albumKey(message);
        const previous = runs.at(-1);

        if (key && previous?.key === key) {
            previous.members.push(message);
        } else {
            runs.push({ key, members: [message] });
        }
    });

    return runs.map(({ members }) => {
        if (members.length === 1) return { lead: members[0], album: null, members };

        const album = [...members].sort(
            (first, second) => (readMediaGroup(first)?.index ?? 0) - (readMediaGroup(second)?.index ?? 0),
        );

        return { lead: members[0], album, members };
    });
}
