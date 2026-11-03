import Avatar from 'dashboard/components-next/avatar/Avatar';
import Icon from 'dashboard/components-next/icon/Icon';
import { conversationAvatar } from 'shared/avatar/avatarSeed';
import { shortTimestamp } from 'shared/helpers/timeHelper';
import { t } from '../../../i18n';
import type { Conversation } from '../types';

const MAX_FACES = 3;
const FACE_SIZE = 24;

function senderName(conversation: Conversation): string {
    return conversation.meta.sender?.name || '';
}

function stripLines(conversations: Conversation[]): { title: string; detail: string } {
    const time = shortTimestamp(Math.min(...conversations.map(conversation => conversation.waiting_since)));
    if (conversations.length === 1) {
        return {
            title: t('CHAT_LIST.AWAITING_REPLY.TITLE_ONE', { name: senderName(conversations[0]) }),
            detail: t('CHAT_LIST.AWAITING_REPLY.SINCE_ONE', { time }),
        };
    }

    return {
        title: t('CHAT_LIST.AWAITING_REPLY.TITLE_MANY', { count: conversations.length }),
        detail: t('CHAT_LIST.AWAITING_REPLY.SINCE_MANY', { time, names: conversations.map(senderName).join(', ') }),
    };
}

function Faces({ conversations }: { conversations: Conversation[] }) {
    return (
        <span className="flex shrink-0 -space-x-2">
            {conversations.slice(0, MAX_FACES).map(conversation => (
                <span key={conversation.id} className="flex rounded-full ring-2 ring-n-amber-3">
                    <Avatar
                        name={conversation.meta.sender?.name || ''}
                        {...conversationAvatar(conversation.group, conversation.meta.sender?.id ?? 0, conversation.meta.sender?.thumbnail)}
                        size={FACE_SIZE}
                        roundedFull
                    />
                </span>
            ))}
        </span>
    );
}

// Dải nhắc đầu danh sách hội thoại: ai đang chờ mình trả lời, ở bất kỳ kênh nào.
// Bấm để xem riêng những hội thoại đó; đang xem thì dải thành tiêu đề kèm nút quay lại.
export default function AwaitingReplyStrip({
    conversations,
    isOpen,
    onToggle,
}: {
    conversations: Conversation[];
    isOpen: boolean;
    onToggle: () => void;
}) {
    if (isOpen) {
        return (
            <div className="flex flex-col gap-1 px-4 pb-2">
                <div className="flex items-center gap-2 min-w-0">
                    <button
                        type="button"
                        aria-label={t('CHAT_LIST.AWAITING_REPLY.BACK')}
                        title={t('CHAT_LIST.AWAITING_REPLY.BACK')}
                        className="grid place-content-center size-8 shrink-0 -ms-2 rounded-lg text-n-slate-11 hover:bg-n-alpha-2 active:scale-[0.97]"
                        onClick={onToggle}
                    >
                        <Icon icon="i-lucide-arrow-left" className="size-4" />
                    </button>
                    <Icon icon="i-lucide-hourglass" className="size-4 shrink-0 text-n-amber-11" />
                    <h2 className="flex-1 min-w-0 mb-0 text-sm font-semibold truncate text-n-slate-12">
                        {t('CHAT_LIST.AWAITING_REPLY.HEADING')}
                    </h2>
                    <span className="shrink-0 rounded-full bg-n-amber-3 px-2 text-xs font-medium leading-5 tabular-nums text-n-amber-11">
                        {conversations.length}
                    </span>
                </div>
                <p className="mb-0 text-xs text-n-slate-11">
                    {conversations.length ? t('CHAT_LIST.AWAITING_REPLY.HINT') : t('CHAT_LIST.AWAITING_REPLY.ALL_DONE')}
                </p>
            </div>
        );
    }

    if (!conversations.length) return null;

    const { title, detail } = stripLines(conversations);

    return (
        <div className="px-3 pb-2">
            <button
                type="button"
                aria-label={t('CHAT_LIST.AWAITING_REPLY.OPEN')}
                data-awaiting-reply-strip
                className="flex items-center gap-3 w-full min-w-0 rounded-xl bg-n-amber-3 px-3 py-2 text-start transition-colors hover:bg-n-amber-4 active:scale-[0.99]"
                onClick={onToggle}
            >
                <Faces conversations={conversations} />
                <span className="flex flex-col flex-1 min-w-0">
                    <span className="text-[13px] font-medium leading-5 truncate text-n-slate-12">{title}</span>
                    <span className="text-xs leading-4 truncate text-n-amber-11">{detail}</span>
                </span>
                <Icon icon="i-lucide-chevron-right" className="size-4 shrink-0 text-n-slate-11" />
            </button>
        </div>
    );
}
