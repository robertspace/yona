import { useEffect, useState } from 'react';
import { usePage } from '@inertiajs/react';

import { t } from '../../../../i18n';
import { useAlert } from 'dashboard/composables/useAlert';
import { parseApiErrorMessage } from 'dashboard/helper/apiClient';
import { fetchInboxAgentBot, setInboxAgentBot } from 'dashboard/composables/useAgentBots';
import type { AgentBot } from 'dashboard/composables/useAgentBots';
import LoadingState from 'dashboard/components/widgets/LoadingState';
import Switch from 'dashboard/components-next/switch/Switch';
import type { Inbox } from '../types';
import type { DashboardPageProps } from '../../../types';

interface BotConfigurationPageProps {
    inbox: Inbox;
}

export default function BotConfigurationPage({ inbox }: BotConfigurationPageProps) {
    const { currentAccount } = usePage<DashboardPageProps>().props;
    const accountId = currentAccount!.id;
    const [bot, setBot] = useState<AgentBot | null>(null);
    const [enabled, setEnabled] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setFailed(false);
        void fetchInboxAgentBot(accountId, inbox.id)
            .then(configuration => {
                if (cancelled) return;
                setBot(configuration.bot);
                setEnabled(configuration.enabled);
            })
            .catch(() => { if (!cancelled) setFailed(true); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [accountId, inbox.id]);

    const toggle = async (next: boolean) => {
        if (saving || !bot || failed) return;
        setSaving(true);
        try {
            await setInboxAgentBot(accountId, inbox.id, next);
            setEnabled(next);
            useAlert(t('AGENT_BOTS.BOT_CONFIGURATION.SUCCESS_MESSAGE'));
        } catch (error) {
            useAlert(parseApiErrorMessage(error) || t('AGENT_BOTS.BOT_CONFIGURATION.ERROR_MESSAGE'));
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="mx-6 max-w-4xl"><LoadingState /></div>;

    return (
        <div className="mx-6 max-w-4xl">
            <section className="panel-surface rounded-xl p-4 flex items-start justify-between gap-4">
                <div className="flex flex-col gap-2">
                    <h2 className="text-heading-3 text-n-slate-12">{t('AGENT_BOTS.BOT_CONFIGURATION.TITLE')}</h2>
                    <p className="text-body-main text-n-slate-11">{t('AGENT_BOTS.ACCOUNT_CONFIGURATION.DESCRIPTION')}</p>
                    <p className="text-body-main text-n-slate-12">
                        {failed ? t('AGENT_BOTS.BOT_CONFIGURATION.ERROR_MESSAGE') : bot?.name || t('AGENT_BOTS.ACCOUNT_CONFIGURATION.NONE')}
                    </p>
                </div>
                <Switch
                    className="flex min-h-11 min-w-11 items-center justify-center"
                    value={enabled && bot !== null}
                    disabled={saving || bot === null || failed}
                    ariaLabel={t('AGENT_BOTS.ACCOUNT_CONFIGURATION.ENABLE_CHANNEL')}
                    onChange={next => void toggle(next)}
                />
            </section>
        </div>
    );
}
