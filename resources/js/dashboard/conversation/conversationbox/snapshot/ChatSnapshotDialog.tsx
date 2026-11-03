import { format } from 'date-fns';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';

import Button from 'dashboard/components-next/button/Button';
import Dialog from 'dashboard/components-next/dialog/Dialog';
import type { DialogHandle } from 'dashboard/components-next/dialog/Dialog';
import Icon from 'dashboard/components-next/icon/Icon';
import { SenderIdentityContext } from 'dashboard/components-next/message/SenderIdentityContext';
import Segmented from 'dashboard/components-next/segmented/Segmented';
import Switch from 'dashboard/components-next/switch/Switch';
import { t } from '../../../../i18n';
import type { Conversation, ConversationMessage } from '../../types';
import { canvasToPng, renderChatSnapshot } from './chatSnapshot';
import type { SnapshotTheme } from './chatSnapshot';
import {
    DEFAULT_SNAPSHOT_MESSAGES,
    MIN_SNAPSHOT_MESSAGES,
    availableSnapshotCount,
    buildSnapshotScene,
    pickSnapshotMessages,
} from './snapshotScene';

function snapshotFileName(): string {
    return `yona-chat-${format(new Date(), 'yyyyMMdd-HHmm')}.png`;
}

type SnapshotAction = 'download' | 'copy' | 'share';

const canCopyImage = typeof window !== 'undefined' && 'ClipboardItem' in window && Boolean(navigator.clipboard?.write);

const canShareImage =
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [new File([], 'snapshot.png', { type: 'image/png' })] });

// "Chụp đoạn chat": từ một tin, vẽ vài tin liền nhau thành ảnh đẹp để gửi đi nơi khác,
// có thể ẩn tên và ảnh của mọi người. Ảnh vẽ ngay trên máy, không gửi lên máy chủ.
export default function ChatSnapshotDialog({
    conversation,
    messages,
    anchorMessageId,
    channelName,
    onClose,
}: {
    conversation: Conversation;
    messages: ConversationMessage[];
    anchorMessageId: number;
    channelName: string;
    onClose: () => void;
}) {
    const dialogRef = useRef<DialogHandle>(null);
    const identity = useContext(SenderIdentityContext);
    const maxCount = availableSnapshotCount(messages);
    const [count, setCount] = useState(() => Math.min(DEFAULT_SNAPSHOT_MESSAGES, Math.max(MIN_SNAPSHOT_MESSAGES, maxCount)));
    const [hideIdentities, setHideIdentities] = useState(false);
    const [theme, setTheme] = useState<SnapshotTheme>('light');
    const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
    const [isRendering, setRendering] = useState(true);
    const [busyAction, setBusyAction] = useState<SnapshotAction | null>(null);
    // Toast nằm dưới lớp hộp thoại nên kết quả thao tác báo ngay trong hộp thoại.
    const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
    // Hộp thoại chỉ dựng nội dung khi đã mở: nhận khung xem trước qua callback ref.
    const [previewContainer, setPreviewContainer] = useState<HTMLDivElement | null>(null);
    // Mã hoá PNG tốn cả giây với ảnh dài: chỉ làm khi cần, mỗi bản vẽ một lần.
    const pngRef = useRef<{ canvas: HTMLCanvasElement; png: Promise<Blob> } | null>(null);

    useEffect(() => {
        dialogRef.current?.open();
    }, []);

    const picked = useMemo(() => pickSnapshotMessages(messages, anchorMessageId, count), [messages, anchorMessageId, count]);

    useEffect(() => {
        let isCurrent = true;
        setRendering(true);
        const scene = buildSnapshotScene({ conversation, messages: picked, identity, channelName, hideIdentities });

        renderChatSnapshot(scene, theme)
            .then(rendered => {
                if (isCurrent) setCanvas(rendered);
            })
            .catch(() => {
                if (isCurrent) setNotice({ tone: 'error', text: t('CONVERSATION.SNAPSHOT.RENDER_ERROR') });
            })
            .finally(() => {
                if (isCurrent) setRendering(false);
            });

        return () => {
            isCurrent = false;
        };
    }, [conversation, picked, identity, channelName, hideIdentities, theme]);

    useEffect(() => {
        if (!previewContainer || !canvas) return;
        canvas.dataset.chatSnapshotPreview = '';
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', t('CONVERSATION.SNAPSHOT.PREVIEW_ALT'));
        canvas.className = 'block shrink-0 w-full max-w-[440px] h-auto';
        previewContainer.replaceChildren(canvas);
    }, [canvas, previewContainer]);

    const pngOf = (rendered: HTMLCanvasElement): Promise<Blob> => {
        if (pngRef.current?.canvas !== rendered) pngRef.current = { canvas: rendered, png: canvasToPng(rendered) };

        return pngRef.current.png;
    };

    const run = async (action: SnapshotAction, perform: (png: Promise<Blob>) => Promise<void>) => {
        if (!canvas) return;
        setBusyAction(action);
        setNotice(null);
        try {
            await perform(pngOf(canvas));
        } finally {
            setBusyAction(null);
        }
    };

    const download = () =>
        run('download', async png => {
            const url = URL.createObjectURL(await png);
            const link = document.createElement('a');
            link.href = url;
            link.download = snapshotFileName();
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        });

    // ClipboardItem nhận thẳng Promise để Safari không coi là hết lượt bấm khi đợi mã hoá.
    const copy = () =>
        run('copy', async png => {
            try {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
                setNotice({ tone: 'success', text: t('CONVERSATION.SNAPSHOT.COPIED') });
            } catch {
                setNotice({ tone: 'error', text: t('CONVERSATION.SNAPSHOT.COPY_ERROR') });
            }
        });

    const share = () =>
        run('share', async png => {
            try {
                await navigator.share({ files: [new File([await png], snapshotFileName(), { type: 'image/png' })] });
            } catch {
                // Người dùng đóng bảng chia sẻ: không có gì phải báo.
            }
        });

    const changeCount = (delta: number) => setCount(value => Math.min(maxCount, Math.max(MIN_SNAPSHOT_MESSAGES, value + delta)));

    return (
        <Dialog
            ref={dialogRef}
            type="edit"
            width="lg"
            title={t('CONVERSATION.SNAPSHOT.TITLE')}
            description={t('CONVERSATION.SNAPSHOT.DESCRIPTION')}
            closeOnBackdrop
            onClose={onClose}
            footer={
                <div className="flex flex-wrap items-center justify-end w-full gap-2">
                    {canShareImage ? (
                        <Button
                            type="button"
                            variant="faded"
                            color="slate"
                            icon="i-lucide-share-2"
                            label={t('CONVERSATION.SNAPSHOT.SHARE')}
                            disabled={!canvas || busyAction !== null}
                            isLoading={busyAction === 'share'}
                            onClick={share}
                        />
                    ) : null}
                    {canCopyImage ? (
                        <Button
                            type="button"
                            variant="faded"
                            color="slate"
                            icon="i-lucide-copy"
                            label={t('CONVERSATION.SNAPSHOT.COPY')}
                            disabled={!canvas || busyAction !== null}
                            isLoading={busyAction === 'copy'}
                            onClick={copy}
                        />
                    ) : null}
                    <Button type="button" icon="i-lucide-download" label={t('CONVERSATION.SNAPSHOT.DOWNLOAD')}
                        disabled={!canvas || busyAction !== null}
                        isLoading={busyAction === 'download'}
                        onClick={download}
                    />
                </div>
            }
        >
            <div className="flex flex-col gap-4">
                <div
                    ref={setPreviewContainer}
                    aria-busy={isRendering}
                    className={`flex items-start justify-center max-h-[min(52vh,520px)] min-h-40 overflow-y-auto rounded-xl bg-n-alpha-1 transition-opacity ${isRendering ? 'opacity-60' : ''}`}
                />
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                    <div className="flex items-center gap-2">
                        <span className="text-sm text-n-slate-11">{t('CONVERSATION.SNAPSHOT.COUNT')}</span>
                        <div className="flex items-center rounded-lg border border-n-weak">
                            <button
                                type="button"
                                aria-label={t('CONVERSATION.SNAPSHOT.FEWER')}
                                className="grid place-content-center size-9 text-n-slate-11 disabled:opacity-40"
                                disabled={count <= MIN_SNAPSHOT_MESSAGES}
                                onClick={() => changeCount(-1)}
                            >
                                <Icon icon="i-lucide-minus" className="size-4" />
                            </button>
                            <span className="w-7 text-sm font-medium text-center tabular-nums text-n-slate-12" aria-live="polite">
                                {count}
                            </span>
                            <button
                                type="button"
                                aria-label={t('CONVERSATION.SNAPSHOT.MORE')}
                                className="grid place-content-center size-9 text-n-slate-11 disabled:opacity-40"
                                disabled={count >= maxCount}
                                onClick={() => changeCount(1)}
                            >
                                <Icon icon="i-lucide-plus" className="size-4" />
                            </button>
                        </div>
                    </div>
                    <Segmented
                        size="sm"
                        appearance="pill"
                        ariaLabel={t('CONVERSATION.SNAPSHOT.THEME')}
                        value={theme}
                        options={[
                            { value: 'light', label: t('CONVERSATION.SNAPSHOT.LIGHT'), icon: 'i-lucide-sun' },
                            { value: 'dark', label: t('CONVERSATION.SNAPSHOT.DARK'), icon: 'i-lucide-moon' },
                        ]}
                        onChange={value => setTheme(value as SnapshotTheme)}
                    />
                </div>
                <Switch value={hideIdentities} label={t('CONVERSATION.SNAPSHOT.HIDE_IDENTITIES')} onChange={setHideIdentities} />
                <p
                    aria-live="polite"
                    className={`mb-0 min-h-5 text-sm ${notice?.tone === 'error' ? 'text-n-ruby-11' : 'text-n-teal-11'}`}
                >
                    {notice?.text}
                </p>
            </div>
        </Dialog>
    );
}
