import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';

import Avatar from 'dashboard/components-next/avatar/Avatar';
import Button from 'dashboard/components-next/button/Button';
import { avatarSeed } from 'shared/avatar/avatarSeed';

import { t } from '../../i18n';
import type { TheaterPerson } from '../types';
import type { ChatLine } from '../useTheaterSession';

interface ChatPanelProps {
    lines: ChatLine[];
    people: TheaterPerson[];
    maxLength: number;
    onSay: (text: string) => void;
}

// Còn cách đáy bao nhiêu thì coi như đang đọc tin mới nhất và tự cuộn theo.
const STICK_TO_BOTTOM_PX = 48;

// Trò chuyện kiểu live chat của YouTube: tên và lời nói trên cùng một dòng, ô nhập ghim ở đáy.
export default function ChatPanel({ lines, people, maxLength, onSay }: ChatPanelProps) {
    const [draft, setDraft] = useState('');
    const listRef = useRef<HTMLOListElement>(null);
    const stickToBottom = useRef(true);
    const personOf = (userId: number) => people.find(person => person.id === userId);

    useEffect(() => {
        const list = listRef.current;
        if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
    }, [lines]);

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (!draft.trim()) return;
        onSay(draft);
        setDraft('');
        stickToBottom.current = true;
        // Gửi xong trả phím về cảnh như chat trong game, để WASD đi tiếp chứ không gõ vào ô.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <ol
                ref={listRef}
                onScroll={event => {
                    const list = event.currentTarget;
                    stickToBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < STICK_TO_BOTTOM_PX;
                }}
                className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3"
            >
                {lines.length === 0 ? (
                    <li className="m-auto max-w-60 text-center text-sm text-n-slate-10">{t('THEATER.ROOM.CHAT.EMPTY')}</li>
                ) : (
                    lines.map(line => {
                        const person = personOf(line.userId);
                        return (
                            <li key={line.id} className="flex items-start gap-2">
                                <Avatar name={person?.name ?? ''} src={person?.avatarUrl ?? ''} seed={avatarSeed('user', line.userId)} size={24} roundedFull />
                                <p className="min-w-0 flex-1 break-words text-sm leading-6 text-n-slate-12">
                                    <span className="me-1.5 font-medium text-n-slate-11">{person?.name ?? t('THEATER.ROOM.CHAT.SOMEONE')}</span>
                                    {line.text}
                                </p>
                            </li>
                        );
                    })
                )}
            </ol>
            <form onSubmit={submit} className="flex items-center gap-2 border-t border-n-weak p-3">
                <input
                    value={draft}
                    onChange={event => setDraft(event.target.value)}
                    onKeyDown={event => event.key === 'Escape' && event.currentTarget.blur()}
                    maxLength={maxLength}
                    placeholder={t('THEATER.ROOM.SAY_PLACEHOLDER')}
                    aria-label={t('THEATER.ROOM.SAY_PLACEHOLDER')}
                    className="field-surface h-10 min-w-0 flex-1 rounded-lg px-3 text-sm text-n-slate-12 outline-none placeholder:text-n-slate-10"
                />
                <Button className="size-10 shrink-0" icon="i-lucide-send-horizontal" aria-label={t('THEATER.ROOM.SEND')} title={t('THEATER.ROOM.SEND')} type="submit" disabled={!draft.trim()} />
            </form>
        </div>
    );
}
