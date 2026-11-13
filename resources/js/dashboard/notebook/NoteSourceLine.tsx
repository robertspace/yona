import { format } from 'date-fns';

import ChannelIcon from 'dashboard/components-next/icon/ChannelIcon';
import { formatInLocale } from 'shared/helpers/timeHelper';
import { t } from '../../i18n';
import type { NoteSource } from './api';
import { WRAPPING_TEXT } from './EntryChip';

// Nguồn của ghi chú lưu từ tin: kênh, người, giờ của tin gốc.
export default function NoteSourceLine({ source, className = '' }: { source: NoteSource; className?: string }) {
    const messageAt = source.message_at ? new Date(source.message_at) : null;
    const parts = [source.name, messageAt ? t('NOTEBOOK.MESSAGE_AT', { time: `${formatInLocale(messageAt, 'h:mm a')}, ${format(messageAt, 'dd/MM')}` }) : null];

    return (
        <span className={`flex min-w-0 items-start gap-1.5 text-xs text-n-slate-11 ${className}`.trim()}>
            {source.inbox ? <ChannelIcon inbox={source.inbox} className="size-3.5 shrink-0" /> : null}
            <span className={WRAPPING_TEXT}>{parts.filter(Boolean).join(' · ')}</span>
        </span>
    );
}
