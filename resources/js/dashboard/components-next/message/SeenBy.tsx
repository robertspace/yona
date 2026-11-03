import Avatar from 'dashboard/components-next/avatar/Avatar';
import type { ConversationReader } from 'dashboard/conversation/readersApi';

import { t } from '../../../i18n';

// Ảnh nhỏ của những người đã đọc tới tin này, nằm sát mép phải dưới bong bóng.
// Nhóm đông chỉ hiện vài mặt và số người còn lại; tên đầy đủ ở tooltip.
const VISIBLE_FACES = 4;
const FACE_SIZE = 16;
const NAMED_IN_TOOLTIP = 10;

function seenByLabel(readers: readonly ConversationReader[]): string {
    const names = readers.slice(0, NAMED_IN_TOOLTIP).map(reader => reader.name).join(', ');
    const hidden = readers.length - NAMED_IN_TOOLTIP;
    const label = t('CONVERSATION.SEEN_BY', { names });

    return hidden > 0 ? `${label} ${t('CONVERSATION.SEEN_BY_MORE', { count: hidden })}` : label;
}

export default function SeenBy({ readers }: { readers: readonly ConversationReader[] }) {
    const faces = readers.slice(0, VISIBLE_FACES);
    const hidden = readers.length - faces.length;
    const label = seenByLabel(readers);

    return (
        <li className="list-none flex justify-end pt-0.5 pb-1" data-testid="seen-by">
            <span className="flex items-center gap-0.5 motion-safe:animate-fade-in-up" title={label} aria-label={label} role="img">
                {faces.map(reader => (
                    <Avatar
                        key={reader.key}
                        name={reader.name}
                        src={reader.avatar ?? undefined}
                        seed={reader.avatar_seed ?? undefined}
                        size={FACE_SIZE}
                        roundedFull
                    />
                ))}
                {hidden > 0 && <span className="text-[10px] leading-4 font-medium text-n-slate-11 ps-0.5">+{hidden}</span>}
            </span>
        </li>
    );
}
