import type { ConversationReader } from 'dashboard/conversation/readersApi';
import type { ConversationMessage } from 'dashboard/conversation/types';

import { MESSAGE_TYPES } from '../constants';
import { readGroupSender } from './groupSender';

// Mỗi người đọc đứng dưới tin cuối cùng họ đã đọc tới, như ảnh "đã xem" của các ứng
// dụng nhắn tin. Tin cuối đó là của chính họ thì không đặt: họ viết thì hẳn đã thấy.

function isMarkable(message: ConversationMessage): boolean {
    return message.message_type !== MESSAGE_TYPES.ACTIVITY && !message.private;
}

function isWrittenBy(message: ConversationMessage, reader: ConversationReader): boolean {
    if (message.message_type !== MESSAGE_TYPES.INCOMING) return false;

    const groupSender = readGroupSender(message.content_attributes ?? {});

    return groupSender === null || groupSender.externalId === reader.key;
}

function lastSeenBy(messages: readonly ConversationMessage[], reader: ConversationReader): ConversationMessage | undefined {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
        if (messages[index].created_at <= reader.seen_at) return messages[index];
    }

    return undefined;
}

export function placeReadMarkers(
    messages: readonly ConversationMessage[],
    readers: readonly ConversationReader[],
): Map<number, ConversationReader[]> {
    const markers = new Map<number, ConversationReader[]>();
    const markable = messages.filter(isMarkable);

    readers.forEach(reader => {
        const lastSeen = lastSeenBy(markable, reader);
        if (!lastSeen || isWrittenBy(lastSeen, reader)) return;

        markers.set(lastSeen.id, [...(markers.get(lastSeen.id) ?? []), reader]);
    });

    markers.forEach(list => list.sort((a, b) => b.seen_at - a.seen_at));

    return markers;
}
