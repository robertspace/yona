import type { ReactNode } from 'react';

import type { ConversationMessage } from 'dashboard/conversation/types';

import BaseBubble, { bubbleSurfaceClass } from './Base';
import FormattedContent from './FormattedContent';
import MediaGrid from '../chips/MediaGrid';
import { ORIENTATION } from '../constants';
import type { MessageAttachment } from '../helpers/attachments';
import { emphasizeMentions, readGroupMentions } from '../helpers/groupSender';
import { useMessageContext } from '../provider';

interface AlbumBubbleProps {
    messages: readonly ConversationMessage[];
    renderTile: (message: ConversationMessage, tile: ReactNode) => ReactNode;
}

// Lưới ảnh của một album: phần đầu (người gửi, trích dẫn) theo tin đại diện, mỗi ô giữ
// thao tác và cảm xúc của tin chứa nó, chú thích của ảnh nào thì đứng dưới lưới.
export default function AlbumBubble({ messages, renderTile }: AlbumBubbleProps) {
    const { variant, orientation, groupPosition } = useMessageContext();
    const tiles = messages.map(message => ({
        message,
        attachment: (message.attachments as unknown as MessageAttachment[])[0],
    }));
    const captioned = messages.filter(message => message.content);
    const sideAlignClass = orientation === ORIENTATION.RIGHT ? 'items-end' : 'items-start';

    return (
        <BaseBubble bare hideReactions className={`flex flex-col gap-1 ${sideAlignClass}`} dataBubbleName="album">
            <MediaGrid
                media={tiles.map(tile => tile.attachment)}
                className="max-w-full"
                wrapTile={(attachment, content) => renderTile(tiles.find(tile => tile.attachment.id === attachment.id)!.message, content)}
            />
            {captioned.map(message => (
                <div
                    key={message.id}
                    data-media-caption
                    className={`max-w-full min-w-0 px-4 py-3 overflow-hidden ${bubbleSurfaceClass(variant, orientation, groupPosition)}`}
                >
                    <FormattedContent content={emphasizeMentions(message.content!, readGroupMentions(message.content_attributes ?? {}))} />
                </div>
            ))}
        </BaseBubble>
    );
}
