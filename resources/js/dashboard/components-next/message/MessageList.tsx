import { forwardRef, Fragment, useMemo } from 'react';
import { messageSentAt } from 'dashboard/conversation/messageTime';
import type { ReactNode, UIEventHandler } from 'react';
import { fromUnixTime, isToday } from 'date-fns';

import type { GroupMember } from 'dashboard/conversation/groupMembersApi';
import type { ConversationReader } from 'dashboard/conversation/readersApi';
import type { ConversationMessage } from 'dashboard/conversation/types';
import { needsTimeDivider, resolveGroupPositions } from 'shared/helpers/messageGrouping';
import type { GroupableMessage } from 'shared/helpers/messageGrouping';
import { messageStamp, messageTimestamp } from 'shared/helpers/timeHelper';

import Message from './Message';
import SeenBy from './SeenBy';
import { groupMediaAlbums } from './helpers/mediaGroup';
import { placeReadMarkers } from './helpers/readMarkers';
import { MESSAGE_STATUS, MESSAGE_TYPES } from './constants';
import type { MessageAttachment } from './helpers/attachments';
import { createReactorNameResolver } from './helpers/reactions';
import { readInReplyToId } from './helpers/replyQuote';
import { messageSenderKey } from './helpers/senderIdentity';
import { callNoticeSide } from './helpers/callNotice';
import { withoutSupersededStartNotices } from 'dashboard/calls/callLog';
import { withoutHiddenActivities } from 'dashboard/conversation/hiddenActivities';

// Port từ dashboard/components-next/message/MessageList.vue — slot Vue
// (beforeAll/unreadBadge/after) thành props ReactNode; gộp nhóm tin và mốc thời
// gian theo luật dùng chung ở shared/helpers/messageGrouping. Bỏ ở B3: retry (chưa có sendMessageWithData ở spine).
// Tin được trả lời nằm ngoài trang đang tải do nơi dựng danh sách tra riêng và
// truyền vào qua `replyTargets`.

interface MessageListProps {
    messages: ConversationMessage[];
    channelType: string | null;
    inboxCapabilities?: readonly string[];
    // Danh sách media của cả hội thoại (gallery) — getter store bên gốc.
    chatAttachments?: MessageAttachment[];
    firstUnreadId?: number | null;
    className?: string;
    // Khung chat có hình nền (vẽ ở khung ngoài): danh sách trong suốt, vạch ngày đổi sang dạng viên để đọc được trên nền.
    hasWallpaper?: boolean;
    beforeAll?: ReactNode;
    unreadBadge?: ReactNode;
    after?: ReactNode;
    onScroll?: UIEventHandler<HTMLUListElement>;
    onRetry?: (message: ConversationMessage) => Promise<void> | void;
    onToggleReaction?: (message: ConversationMessage, emoji: string) => Promise<void> | void;
    onDeleteMessage?: (message: ConversationMessage) => Promise<void> | void;
    // Tin gốc nằm ngoài danh sách đã tra: message = có, null = không tồn tại.
    replyTargets?: ReadonlyMap<number, ConversationMessage | null>;
    onReplyTo?: (message: ConversationMessage) => void;
    onForward?: (message: ConversationMessage) => void;
    onCreateCannedResponse?: (message: ConversationMessage) => void;
    onTranslate?: (message: ConversationMessage) => void;
    onMakeSticker?: (message: ConversationMessage) => void;
    onSnapshot?: (message: ConversationMessage) => void;
    onSaveToNotebook?: (message: ConversationMessage) => void;
    onTogglePin?: (message: ConversationMessage) => void;
    // Tin đang được ghim ở đầu hội thoại: nút ghim trên menu đổi thành bỏ ghim.
    pinnedMessageIds?: ReadonlySet<number>;
    onJumpToMessage?: (messageId: number) => void;
    // Danh bạ hội thoại nhóm: đặt tên cho người thả cảm xúc chưa từng nhắn tin.
    groupMembers?: readonly GroupMember[];
    // Người bên kia đã đọc tới đâu: ảnh nhỏ dưới tin cuối mỗi người đã đọc.
    readers?: readonly ConversationReader[];
}

const NO_READERS: readonly ConversationReader[] = [];
const NO_PINNED_MESSAGES: ReadonlySet<number> = new Set();

const NO_GROUP_MEMBERS: readonly GroupMember[] = [];

const NO_REPLY_TARGETS: ReadonlyMap<number, ConversationMessage | null> = new Map();

const STANDALONE_MESSAGE_TYPES: number[] = [MESSAGE_TYPES.TEMPLATE, MESSAGE_TYPES.ACTIVITY];

// Quy tin của hộp thư về dạng luật gộp nhóm dùng chung hiểu được: khác loại tin
// (khách/nhân viên) là khác người gửi; tin lỗi, tin mẫu, tin hoạt động đứng riêng. Tin cuộc gọi
// có người khởi tạo gộp cụm với tin của người đó như tin đi/tin đến thường.
function toGroupableMessage(message: ConversationMessage): GroupableMessage {
    const noticeSide = callNoticeSide(message);
    const groupedType = noticeSide === null ? message.message_type : noticeSide === 'own' ? MESSAGE_TYPES.OUTGOING : MESSAGE_TYPES.INCOMING;

    return {
        senderKey: `${groupedType}:${messageSenderKey(message) ?? ''}`,
        createdAt: messageSentAt(message),
        standalone:
            message.status === MESSAGE_STATUS.FAILED || (noticeSide === null && STANDALONE_MESSAGE_TYPES.includes(message.message_type)),
    };
}

function timeDividerLabel(createdAt: number): string {
    return isToday(fromUnixTime(createdAt)) ? messageStamp(createdAt) : messageTimestamp(createdAt, 'LLL d, h:mm a');
}

/**
 * Tin được trả lời: tra trong danh sách đang hiển thị trước, rồi tới các tin đã
 * tra riêng. `content_attributes.in_reply_to` do lõi đặt (Message#ensureInReplyTo),
 * nên mọi kênh dùng chung một đường. undefined = chưa biết (đang tải hoặc không trả lời).
 */
function findInReplyTo(
    message: ConversationMessage,
    messages: ConversationMessage[],
    replyTargets: ReadonlyMap<number, ConversationMessage | null> = NO_REPLY_TARGETS,
): ConversationMessage | null | undefined {
    const inReplyToId = readInReplyToId(message.content_attributes ?? {});

    if (inReplyToId === null) return undefined;

    return messages.find(candidate => candidate.id === inReplyToId) ?? replyTargets.get(inReplyToId);
}

function findChoiceOf(message: ConversationMessage, messages: ConversationMessage[]): ConversationMessage | null {
    const questionId = Number(message.content_attributes?.choice_of);

    return questionId ? (messages.find(candidate => candidate.id === questionId) ?? null) : null;
}

const MessageList = forwardRef<HTMLUListElement, MessageListProps>(function MessageList(
    {
        messages,
        channelType,
        inboxCapabilities = [],
        chatAttachments = [],
        firstUnreadId = null,
        className = '',
        hasWallpaper = false,
        beforeAll,
        unreadBadge,
        after,
        onScroll,
        onRetry,
        onToggleReaction,
        onDeleteMessage,
        replyTargets = NO_REPLY_TARGETS,
        onReplyTo,
        onForward,
        onCreateCannedResponse,
        onTranslate,
        onMakeSticker,
        onSnapshot,
        onSaveToNotebook,
        onTogglePin,
        pinnedMessageIds = NO_PINNED_MESSAGES,
        onJumpToMessage,
        groupMembers = NO_GROUP_MEMBERS,
        readers = NO_READERS,
    },
    ref,
) {
    // Một sự kiện cuộc gọi một mục: tin bắt đầu đã có thẻ kết thúc thì không vẽ, kể cả khi gộp cụm.
    const visibleMessages = useMemo(() => withoutSupersededStartNotices(withoutHiddenActivities(messages)), [messages]);
    // Một mục là một tin, hoặc cả album ảnh nhận thành nhiều tin liền nhau.
    const entries = useMemo(() => groupMediaAlbums(visibleMessages), [visibleMessages]);
    const groupPositions = useMemo(() => resolveGroupPositions(entries.map(entry => toGroupableMessage(entry.lead))), [entries]);
    const readMarkers = useMemo(() => placeReadMarkers(visibleMessages, readers), [visibleMessages, readers]);
    const resolveReactorName = useMemo(
        () => createReactorNameResolver(messages, groupMembers),
        [messages, groupMembers],
    );

    return (
        <ul
            ref={ref}
            className={`group/message-list px-4 ${hasWallpaper ? '' : 'bg-n-surface-1'} ${className}`}
            data-wallpaper={hasWallpaper ? '' : undefined}
            onScroll={onScroll}
        >
            {beforeAll}
            {entries.map(({ lead, album, members }, index) => {
                const previousEntry = entries[index - 1];
                const readersHere = members.flatMap(member => readMarkers.get(member.id) ?? []);
                const messageProps = (message: ConversationMessage) => ({
                    message,
                    channelType,
                    inboxCapabilities,
                    chatAttachments,
                    resolveReactorName,
                    inReplyTo: findInReplyTo(message, messages, replyTargets),
                    choiceOf: findChoiceOf(message, messages),
                    onRetry,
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
                    isPinned: pinnedMessageIds.has(message.id),
                    onJumpToMessage,
                });

                return (
                    <Fragment key={lead.id}>
                        {members.some(member => member.id === firstUnreadId) && unreadBadge}
                        {needsTimeDivider(previousEntry ? messageSentAt(previousEntry.lead) : null, messageSentAt(lead)) ? (
                            <li
                                data-testid="message-time-divider"
                                className="list-none flex justify-center py-2 text-xs font-medium text-n-slate-11"
                            >
                                <time className="group-data-[wallpaper]/message-list:rounded-full group-data-[wallpaper]/message-list:px-2.5 group-data-[wallpaper]/message-list:py-1 group-data-[wallpaper]/message-list:overlay-surface">
                                    {timeDividerLabel(messageSentAt(lead))}
                                </time>
                            </li>
                        ) : null}
                        <Message
                            {...messageProps(lead)}
                            groupPosition={groupPositions[index]}
                            album={
                                album
                                    ? {
                                          messages: album,
                                          renderTile: (member, tile) => <Message {...messageProps(member)} albumTile={tile} />,
                                      }
                                    : undefined
                            }
                        />
                        {readersHere.length > 0 && <SeenBy readers={readersHere} />}
                    </Fragment>
                );
            })}
            {after}
        </ul>
    );
});

export default MessageList;
