import { usePage } from '@inertiajs/react';

import { t } from '../../../i18n';
import { useAgentBots } from 'dashboard/composables/useAgentBots';
import Dashboard from '../../Dashboard';
import SettingsWrapper from '../SettingsWrapper';
import SettingsLayout from '../SettingsLayout';
import BaseSettingsHeader from '../BaseSettingsHeader';
import type { DashboardPageProps } from '../../types';

export default function AgentBotsIndex() {
    const { currentAccount } = usePage<DashboardPageProps>().props;
    const { bots, isFetching } = useAgentBots(currentAccount!.id);

    return (
        <Dashboard>
            <SettingsWrapper>
                <SettingsLayout
                    isLoading={isFetching}
                    loadingMessage={t('AGENT_BOTS.LIST.LOADING')}
                    header={<BaseSettingsHeader title={t('AGENT_BOTS.HEADER')} description={t('AGENT_BOTS.ACCOUNT_CONFIGURATION.DESCRIPTION')} />}
                    body={
                        <section className="panel-surface rounded-xl p-4 flex flex-col gap-2">
                            <h2 className="text-heading-3 text-n-slate-12">{bots[0]?.name || t('AGENT_BOTS.ACCOUNT_CONFIGURATION.NONE')}</h2>
                            {bots[0]?.description ? <p className="text-body-main text-n-slate-11">{bots[0].description}</p> : null}
                            <p className="text-body-main text-n-slate-11">{t('AGENT_BOTS.ACCOUNT_CONFIGURATION.CHANNEL_HINT')}</p>
                        </section>
                    }
                />
            </SettingsWrapper>
        </Dashboard>
    );
}
