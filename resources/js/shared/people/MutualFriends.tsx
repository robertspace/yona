import Avatar from 'dashboard/components-next/avatar/Avatar';
import type { AvatarStackPerson } from 'shared/avatar/AvatarStack';
import { avatarSeed } from 'shared/avatar/avatarSeed';
import { t } from '../../i18n';

export interface MutualFriends {
    count: number;
    // Vài người đầu (máy chủ giới hạn) để hiện mặt và tên.
    people: AvatarStackPerson[];
}

const FACE_SIZE_PX = 22;

export function mutualFriendsCount(mutual: MutualFriends): string {
    return t('FRIENDS.MUTUAL.COUNT', { count: mutual.count });
}

function mutualFriendsSentence({ count, people }: MutualFriends): string {
    const [first, second] = people.map(person => person.name);
    if (count === 1 || !second) return t('FRIENDS.MUTUAL.ONE', { first });
    if (count === 2) return t('FRIENDS.MUTUAL.TWO', { first, second });

    return t('FRIENDS.MUTUAL.MANY', { first, second, rest: count - 2 });
}

interface MutualFriendsLineProps {
    mutual: MutualFriends;
    // `stacked`: mặt ở trên, câu ở dưới, căn giữa (trang căn giữa như trang link kết bạn).
    stacked?: boolean;
    className?: string;
}

// Bạn chung với một người: mặt vài người chồng lên nhau và câu "Lan và Minh là bạn chung",
// để biết người lạ có quen ai trong số bạn mình trước khi nhận lời mời.
export default function MutualFriendsLine({ mutual, stacked = false, className = '' }: MutualFriendsLineProps) {
    if (mutual.count === 0) return null;

    return (
        <div className={`flex min-w-0 ${stacked ? 'flex-col items-center gap-1.5 text-center' : 'items-center gap-2'} ${className}`}>
            <span className="flex shrink-0 -space-x-1.5">
                {mutual.people.map(person => (
                    <span key={person.user_id} className="flex rounded-full ring-2 ring-n-solid-1">
                        <Avatar
                            src={person.avatar_url ?? undefined}
                            seed={avatarSeed('user', person.user_id)}
                            name={person.name}
                            size={FACE_SIZE_PX}
                            roundedFull
                        />
                    </span>
                ))}
            </span>
            <span className="min-w-0 text-sm text-n-slate-11">{mutualFriendsSentence(mutual)}</span>
        </div>
    );
}
