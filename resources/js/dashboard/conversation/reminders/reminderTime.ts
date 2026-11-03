import {
    addDays,
    addHours,
    differenceInCalendarDays,
    getUnixTime,
    isSaturday,
    isSunday,
    nextMonday,
    nextSaturday,
    setHours,
    startOfHour,
    startOfMinute,
} from 'date-fns';

import { formatInLocale } from 'shared/helpers/timeHelper';
import { t } from '../../../i18n';

const MORNING_HOUR = 9;
const EVENING_HOUR = 20;
// Còn ít hơn chừng này trước giờ tối thì "Tối nay" không còn là một lựa chọn có nghĩa.
const EVENING_MIN_LEAD_HOURS = 1;
const WEEKDAY_LABEL_MAX_DAYS = 6;
// Trước giờ này, "buổi sáng kế tiếp" vẫn là sáng hôm nay.
const NIGHT_END_HOUR = 5;

export type ReminderPresetKey = 'in_an_hour' | 'in_three_hours' | 'this_evening' | 'this_morning' | 'tomorrow' | 'weekend' | 'next_week';

export interface ReminderPreset {
    key: ReminderPresetKey;
    at: Date;
}

const atHour = (date: Date, hour: number): Date => startOfHour(setHours(date, hour));

// Mốc nhắc nhanh theo giờ máy của người dùng, sớm trước; mốc đã qua hoặc trùng nghĩa thì không hiện.
export function reminderPresets(now: Date = new Date()): ReminderPreset[] {
    const presets: Array<ReminderPreset | false> = [
        { key: 'in_an_hour', at: startOfMinute(addHours(now, 1)) },
        { key: 'in_three_hours', at: startOfMinute(addHours(now, 3)) },
        now < addHours(atHour(now, EVENING_HOUR), -EVENING_MIN_LEAD_HOURS) && { key: 'this_evening', at: atHour(now, EVENING_HOUR) },
        now.getHours() < NIGHT_END_HOUR
            ? { key: 'this_morning', at: atHour(now, MORNING_HOUR) }
            : { key: 'tomorrow', at: atHour(addDays(now, 1), MORNING_HOUR) },
        !isSaturday(now) && !isSunday(now) && !isSaturday(addDays(now, 1)) && { key: 'weekend', at: atHour(nextSaturday(now), MORNING_HOUR) },
        { key: 'next_week', at: atHour(nextMonday(now), MORNING_HOUR) },
    ];

    return presets
        .filter((preset): preset is ReminderPreset => preset !== false)
        .sort((first, second) => first.at.getTime() - second.at.getTime())
        // Hai mốc trùng giờ (17:00 + 3 giờ = tối nay 20:00): giữ mốc có tên, đứng sau trong danh sách gốc.
        .filter((preset, index, sorted) => preset.at.getTime() !== sorted[index + 1]?.at.getTime());
}

export const reminderEpoch = (at: Date): number => getUnixTime(at);

// "hôm nay 20:00", "ngày mai 09:00", "Thứ Bảy 09:00", xa hơn thì ngày tháng.
export function reminderTimeLabel(at: Date | string, now: Date = new Date()): string {
    const date = typeof at === 'string' ? new Date(at) : at;
    const time = formatInLocale(date, 'h:mm a');
    const daysAhead = differenceInCalendarDays(date, now);

    if (daysAhead === 0) return t('CHAT_LIST.REMINDERS.TODAY_AT', { time });
    if (daysAhead === 1) return t('CHAT_LIST.REMINDERS.TOMORROW_AT', { time });
    if (daysAhead > 1 && daysAhead <= WEEKDAY_LABEL_MAX_DAYS) return `${formatInLocale(date, 'EEEE')} ${time}`;

    return formatInLocale(date, 'LLL d, h:mm a');
}
