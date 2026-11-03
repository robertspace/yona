import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { usePage } from '@inertiajs/react';

import Dialog from 'dashboard/components-next/dialog/Dialog';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import Button from 'dashboard/components-next/button/Button';
import Avatar from 'dashboard/components-next/avatar/Avatar';
import { avatarSeed } from 'shared/avatar/avatarSeed';
import { copyTextToClipboard } from 'shared/helpers/clipboard';
import StyledQr from 'shared/qr/StyledQr';
import { t } from '../../i18n';
import type { DashboardPageProps } from '../types';
import { friendLinkUrl, friendQrFileName, renderFriendQrCard } from './friendQrCard';

const QR_SIZE_PX = 200;

type QrAction = 'share' | 'download';

type QrNotice = { tone: 'success' | 'error'; text: string };

// Mã QR và link kết bạn của chính mình (/@username): người khác quét bằng camera điện thoại
// hoặc mở link là tới trang kết bạn. Tải ảnh/chia sẻ là một thẻ có QR, tên và @username.
const MyFriendQrDialog = forwardRef<DialogHandle>(function MyFriendQrDialog(_props, ref) {
    const user = usePage<DashboardPageProps>().props.auth.user;
    const dialogRef = useRef<DialogHandle>(null);
    const [busyAction, setBusyAction] = useState<QrAction | null>(null);
    // Báo ngay trong hộp: toast nằm dưới lớp <dialog> nên không thấy được.
    const [notice, setNotice] = useState<QrNotice | null>(null);
    // Ảnh thẻ dựng sẵn khi mở hộp: Safari bỏ lượt bấm nếu phải đợi vẽ xong mới mở bảng chia sẻ.
    const cardPngRef = useRef<{ url: string; png: Promise<Blob> } | null>(null);

    const username = user?.username ?? null;
    const name = user ? user.display_name || user.name : '';
    const url = username ? friendLinkUrl(username) : '';
    const canShare = typeof navigator.share === 'function';

    const cardPng = (): Promise<Blob> => {
        if (cardPngRef.current?.url !== url) {
            const png = renderFriendQrCard({ url, name, username: username ?? '', hint: t('FRIEND_LINK.MY_QR.SCAN_HINT') });
            png.catch(() => (cardPngRef.current = null));
            cardPngRef.current = { url, png };
        }

        return cardPngRef.current.png;
    };

    useImperativeHandle(ref, () => ({
        open: () => {
            dialogRef.current?.open();
            if (username) void cardPng().catch(() => undefined);
        },
        close: () => dialogRef.current?.close(),
    }));

    const run = async (action: QrAction, perform: () => Promise<void>) => {
        setBusyAction(action);
        setNotice(null);
        try {
            await perform();
        } catch {
            setNotice({ tone: 'error', text: t('FRIEND_LINK.MY_QR.IMAGE_ERROR') });
        } finally {
            setBusyAction(null);
        }
    };

    const copy = async () => {
        try {
            await copyTextToClipboard(url);
            setNotice({ tone: 'success', text: t('FRIEND_LINK.MY_QR.COPIED') });
        } catch {
            setNotice({ tone: 'error', text: t('FRIEND_LINK.MY_QR.COPY_ERROR') });
        }
    };

    const download = () =>
        run('download', async () => {
            const objectUrl = URL.createObjectURL(await cardPng());
            const link = document.createElement('a');
            link.href = objectUrl;
            link.download = friendQrFileName(username ?? 'friend');
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        });

    // Ứng dụng nhận không mở được ảnh thì vẫn còn link trong lời nhắn.
    const share = () =>
        run('share', async () => {
            const file = new File([await cardPng()], friendQrFileName(username ?? 'friend'), { type: 'image/png' });
            const text = `${t('FRIEND_LINK.MY_QR.SHARE_TEXT')}: ${url}`;
            try {
                await navigator.share(navigator.canShare?.({ files: [file] }) ? { files: [file], text } : { text, url });
            } catch {
                // Người dùng đóng bảng chia sẻ: không có gì phải báo.
            }
        });

    return (
        <Dialog
            ref={dialogRef}
            type="edit"
            width="md"
            title={t('FRIEND_LINK.MY_QR.TITLE')}
            description={t('FRIEND_LINK.MY_QR.DESCRIPTION')}
            closeOnBackdrop
            onClose={() => setNotice(null)}
            footer={
                username ? (
                    <div className="flex flex-wrap items-center justify-end w-full gap-2">
                        {canShare ? (
                            <Button
                                type="button"
                                className="max-sm:flex-1"
                                variant="faded"
                                color="slate"
                                icon="i-lucide-share-2"
                                label={t('FRIEND_LINK.MY_QR.SHARE')}
                                disabled={busyAction !== null}
                                isLoading={busyAction === 'share'}
                                onClick={() => void share()}
                            />
                        ) : null}
                        <Button
                            type="button"
                            className="max-sm:flex-1"
                            variant="faded"
                            color="slate"
                            icon="i-lucide-download"
                            label={t('FRIEND_LINK.MY_QR.DOWNLOAD')}
                            disabled={busyAction !== null}
                            isLoading={busyAction === 'download'}
                            onClick={() => void download()}
                        />
                        <Button type="button" className="max-sm:order-first max-sm:basis-full" icon="i-lucide-link" label={t('FRIEND_LINK.MY_QR.COPY')} onClick={() => void copy()} />
                    </div>
                ) : undefined
            }
        >
            {username && user ? (
                <div className="flex flex-col items-center gap-3 text-center">
                    <div className="relative p-3 bg-white rounded-2xl shadow-sm outline outline-1 outline-n-weak">
                        <StyledQr payload={url} size={QR_SIZE_PX} ariaLabel={t('FRIEND_LINK.MY_QR.QR_ALT', { name })} />
                    </div>
                    <div className="flex items-center min-w-0 max-w-full gap-2.5">
                        <Avatar src={user.avatar_url || undefined} seed={avatarSeed('user', user.id)} name={name} size={36} roundedFull />
                        <div className="flex flex-col min-w-0 text-start">
                            <span className="text-sm font-semibold truncate text-n-slate-12">{name}</span>
                            <span className="text-xs truncate text-n-slate-11">@{username}</span>
                        </div>
                    </div>
                    <input
                        readOnly
                        value={url}
                        aria-label={t('FRIEND_LINK.MY_QR.COPY')}
                        className="w-full h-9 px-3 text-sm text-center rounded-lg truncate bg-n-alpha-2 text-n-slate-12 outline-none focus:outline-n-brand"
                        onFocus={event => event.currentTarget.select()}
                    />
                    <p aria-live="polite" className={`m-0 min-h-4 text-xs ${notice?.tone === 'error' ? 'text-n-ruby-11' : 'text-n-teal-11'}`}>
                        {notice?.text}
                    </p>
                </div>
            ) : (
                <p className="m-0 text-sm text-n-slate-11">{t('FRIEND_LINK.MY_QR.NO_USERNAME')}</p>
            )}
        </Dialog>
    );
});

export default MyFriendQrDialog;
