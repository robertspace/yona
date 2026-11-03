import { useEffect, useRef } from 'react';
import { usePage } from '@inertiajs/react';

import { t } from '../../../i18n';
import ToggleSwitch from 'dashboard/components-next/switch/Switch';
import SelectInput from 'dashboard/components-next/select/Select';
import { ICONS } from 'dashboard/icons';
import { DoNotDisturbStatus } from 'dashboard/notifications/components/DoNotDisturbControl';
import {
    browserTimeZone,
    DEFAULT_QUIET_HOURS,
    isQuietHoursFocused,
    useDoNotDisturb,
    type QuietHours,
} from 'dashboard/notifications/doNotDisturb';
import { PreferenceRow } from './AlertSoundPreferences';

const STEP_MINUTES = 30;

const CLOCK_OPTIONS = Array.from({ length: (24 * 60) / STEP_MINUTES }, (_, index) => {
    const minutes = index * STEP_MINUTES;
    const clock = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    return { value: clock, label: clock };
});

/** Giờ yên lặng mỗi ngày và tạm dừng đang chạy — cùng một dữ liệu với nút tạm dừng trong chuông. */
export default function QuietHoursPreferences() {
    const { settings, setQuietHours } = useDoNotDisturb();
    const card = useRef<HTMLDivElement>(null);
    const isFocused = isQuietHoursFocused(usePage().url);

    useEffect(() => {
        if (isFocused) card.current?.scrollIntoView({ block: 'center' });
    }, [isFocused]);
    const quietHours: QuietHours = settings.quiet_hours ?? { ...DEFAULT_QUIET_HOURS, time_zone: browserTimeZone() };
    // Múi giờ theo máy đang chỉnh: đổi giờ ở đâu thì khung giờ tính theo giờ ở đó.
    const update = (patch: Partial<QuietHours>) => setQuietHours({ ...quietHours, ...patch, time_zone: browserTimeZone() });

    return (
        <div ref={card} id="profile-settings-quiet-hours" className="panel-surface flex flex-col gap-4 p-4 rounded-xl">
            <div className="flex items-center justify-between w-full gap-2">
                <div className="flex flex-row items-start gap-2">
                    <span className={`${ICONS.doNotDisturb} size-[1.125rem] flex-shrink-0 mt-0.5 text-n-slate-12`} aria-hidden="true" />
                    <div className="flex flex-col gap-0.5">
                        <span className="text-body-main text-n-slate-12">{t('PROFILE_SETTINGS.FORM.NOTIFICATIONS.QUIET_HOURS.TITLE')}</span>
                        <span className="text-label-small text-n-slate-11">{t('PROFILE_SETTINGS.FORM.NOTIFICATIONS.QUIET_HOURS.NOTE')}</span>
                    </div>
                </div>
                <ToggleSwitch
                    value={quietHours.enabled}
                    ariaLabel={t('PROFILE_SETTINGS.FORM.NOTIFICATIONS.QUIET_HOURS.TITLE')}
                    onChange={enabled => update({ enabled })}
                />
            </div>
            {quietHours.enabled ? (
                <>
                    <PreferenceRow label={t('PROFILE_SETTINGS.FORM.NOTIFICATIONS.QUIET_HOURS.START')} htmlFor="quiet-hours-start">
                        <SelectInput
                            id="quiet-hours-start"
                            value={quietHours.start}
                            options={CLOCK_OPTIONS.filter(option => option.value !== quietHours.end)}
                            onChange={start => update({ start })}
                        />
                    </PreferenceRow>
                    <PreferenceRow label={t('PROFILE_SETTINGS.FORM.NOTIFICATIONS.QUIET_HOURS.END')} htmlFor="quiet-hours-end">
                        <SelectInput
                            id="quiet-hours-end"
                            value={quietHours.end}
                            options={CLOCK_OPTIONS.filter(option => option.value !== quietHours.start)}
                            onChange={end => update({ end })}
                        />
                    </PreferenceRow>
                </>
            ) : null}
            <DoNotDisturbStatus />
        </div>
    );
}
