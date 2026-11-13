import SelectInput from 'dashboard/components-next/select/Select';
import { t } from '../../i18n';
import type { ConnectedCalendar } from './calendarAccountsApi';

export const YONA_CALENDAR_VALUE = 'yona';

// Chọn nơi lưu một mục mới: "Yona" là ghi chú, các lịch ngoài có quyền ghi là sự kiện.
export default function CalendarSelect({
    value,
    calendars,
    includeYona,
    onChange,
}: {
    value: string;
    calendars: ConnectedCalendar[];
    includeYona: boolean;
    onChange: (value: string) => void;
}) {
    const options = [
        ...(includeYona ? [{ value: YONA_CALENDAR_VALUE, label: t('CALENDARS.YONA_NOTE_OPTION') }] : []),
        ...calendars.map(calendar => ({ value: String(calendar.id), label: calendar.name })),
    ];

    return (
        <label className="flex flex-col gap-2">
            <span className="text-sm font-medium text-n-slate-12">{t('CALENDARS.SAVE_TO')}</span>
            <SelectInput value={value} options={options} className="w-full [&>select]:w-full" onChange={onChange} aria-label={t('CALENDARS.SAVE_TO')} />
        </label>
    );
}
