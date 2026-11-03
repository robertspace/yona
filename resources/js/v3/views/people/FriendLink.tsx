import { useEffect, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';

import type { SharedPageProps } from '../../../types';

import { t } from '../../../i18n';
import { useAlert } from 'dashboard/composables/useAlert';
import NextButton from 'dashboard/components-next/button/Button';
import Avatar from 'dashboard/components-next/avatar/Avatar';
import AuthShell, { authCard } from 'v3/components/AuthShell';
import { BrandMark } from '../../components/BrandMark';
import MutualFriendsLine from 'shared/people/MutualFriends';
import type { MutualFriends } from 'shared/people/MutualFriends';

type LinkState = 'self' | 'none' | 'outgoing' | 'incoming' | 'friends';

interface FriendLinkPageProps extends SharedPageProps {
    username: string;
    person: { name: string; username: string; avatar_url: string | null; avatar_seed: string } | null;
    state: LinkState | null;
    mutual: MutualFriends | null;
}

const PERSON_AVATAR_SIZE_PX = 88;

// Trang mở link hoặc quét mã QR kết bạn (/@username), cùng khung với trang mời vào nhóm.
export default function FriendLinkIndex() {
    const { username, person, state, mutual, flash } = usePage<FriendLinkPageProps>().props;
    const [busyAction, setBusyAction] = useState<'friend' | 'message' | null>(null);

    useEffect(() => {
        if (flash.alert) useAlert(flash.alert);
    }, [flash.alert]);

    const post = (action: 'friend' | 'message') => {
        if (busyAction) return;
        setBusyAction(action);
        router.post(`/@${username}/${action}`, {}, {
            preserveScroll: true,
            onError: () => useAlert(t('FRIENDS.REQUESTS.ERROR')),
            onFinish: () => setBusyAction(null),
        });
    };

    // Trang đăng nhập/đăng ký và hộp thư dùng bộ CSS khác trang này: tải lại trọn trang.
    const goTo = (url: string) => window.location.assign(url);

    return (
        <AuthShell>
            <Head>
                <title>{person ? t('FRIEND_LINK.PAGE.TITLE', { name: person.name, username: person.username }) : `@${username}`}</title>
                <meta name="robots" content="noindex, nofollow" />
            </Head>
            <div className={authCard}>
                <div className="flex flex-col items-center text-center gap-1 mb-6">
                    <BrandMark className="h-7" />
                </div>

                {person ? (
                    <div className="flex flex-col items-center text-center gap-2 w-full">
                        <Avatar
                            src={person.avatar_url ?? undefined}
                            seed={person.avatar_seed}
                            name={person.name}
                            size={PERSON_AVATAR_SIZE_PX}
                            roundedFull
                            className="mb-2"
                        />
                        <h1 className="m-0 max-w-full text-2xl font-semibold break-words text-n-slate-12">{person.name}</h1>
                        <p className="m-0 max-w-full text-sm break-all text-n-slate-11">@{person.username}</p>
                        <p className="m-0 mt-2 text-sm text-n-slate-11">{stateMessage(state, person.name)}</p>
                        {mutual ? <MutualFriendsLine mutual={mutual} stacked className="mt-2 max-w-full" /> : null}

                        <div className="flex flex-col gap-3 w-full mt-5">
                            {state === null ? (
                                <>
                                    <NextButton lg type="button" className="w-full font-medium" label={t('FRIEND_LINK.PAGE.SIGNUP')} onClick={() => goTo('/app/auth/signup')} />
                                    <NextButton lg faded slate type="button" className="w-full" label={t('FRIEND_LINK.PAGE.LOGIN')} onClick={() => goTo('/app/login')} />
                                    <p className="m-0 text-xs text-n-slate-11">{t('FRIEND_LINK.PAGE.GUEST_HINT')}</p>
                                </>
                            ) : state === 'self' ? (
                                <NextButton lg type="button" className="w-full font-medium" label={t('FRIEND_LINK.PAGE.OPEN_APP')} onClick={() => goTo('/app')} />
                            ) : (
                                <>
                                    {state === 'none' || state === 'incoming' ? (
                                        <NextButton
                                            lg
                                            type="button"
                                            icon="i-lucide-user-round-plus"
                                            className="w-full font-medium"
                                            label={t(state === 'incoming' ? 'FRIEND_LINK.PAGE.ACCEPT' : 'FRIEND_LINK.PAGE.ADD_FRIEND')}
                                            isLoading={busyAction === 'friend'}
                                            disabled={busyAction !== null}
                                            onClick={() => post('friend')}
                                        />
                                    ) : null}
                                    <NextButton
                                        lg
                                        type="button"
                                        icon="i-lucide-message-circle"
                                        faded={state === 'none' || state === 'incoming'}
                                        slate={state === 'none' || state === 'incoming'}
                                        className="w-full font-medium"
                                        label={t('FRIEND_LINK.PAGE.MESSAGE')}
                                        isLoading={busyAction === 'message'}
                                        disabled={busyAction !== null}
                                        onClick={() => post('message')}
                                    />
                                </>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center text-center gap-3">
                        <h1 className="m-0 text-2xl font-semibold text-n-slate-12">{t('FRIEND_LINK.PAGE.NOT_FOUND_TITLE')}</h1>
                        <p className="m-0 max-w-full text-sm font-medium break-all text-n-slate-12">@{username}</p>
                        <p className="m-0 text-sm text-n-slate-11 max-w-sm">{t('FRIEND_LINK.PAGE.NOT_FOUND_DESC')}</p>
                        <a href="/" className="flex items-center gap-1.5 mt-4 py-3 -my-3 text-sm font-medium w-fit text-n-slate-11 hover:text-n-slate-12">
                            <span className="i-lucide-arrow-left size-4" aria-hidden="true" />
                            {t('FRIEND_LINK.PAGE.BACK_HOME')}
                        </a>
                    </div>
                )}
            </div>
        </AuthShell>
    );
}

function stateMessage(state: LinkState | null, name: string): string {
    switch (state) {
        case 'self':
            return t('FRIEND_LINK.PAGE.SELF');
        case 'incoming':
            return t('FRIEND_LINK.PAGE.INCOMING', { name });
        case 'outgoing':
            return t('FRIEND_LINK.PAGE.REQUEST_SENT', { name });
        case 'friends':
            return t('FRIEND_LINK.PAGE.FRIENDS', { name });
        default:
            return t('FRIEND_LINK.PAGE.INVITE', { name });
    }
}
