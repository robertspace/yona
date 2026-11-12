import Icon from 'dashboard/components-next/icon/Icon';
import { t } from '../../i18n';
import type { NoteColor } from './api';
import { NOTE_COLORS, NOTE_TONES } from './noteTone';

const SWATCH = 'grid size-8 shrink-0 place-content-center rounded-full outline-offset-2 transition-transform hover:scale-110 max-md:size-9';

// Hàng chấm màu: chấm đầu là "Tự động" (không tô, viền nét đứt: màu theo kênh, hoặc xám với ghi chú tự viết),
// sau đó là 8 màu tươi.
export default function NoteColorPicker({
    value,
    onChange,
}: {
    value: NoteColor | null;
    onChange: (color: NoteColor | null) => void;
}) {
    const selectedOutline = (selected: boolean) => (selected ? 'outline outline-2 outline-n-brand' : '');

    return (
        <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-n-slate-12">{t('NOTEBOOK.COLOR')}</span>
            <div role="radiogroup" aria-label={t('NOTEBOOK.COLOR')} className="flex flex-wrap gap-2">
                <button
                    type="button"
                    role="radio"
                    aria-checked={value === null}
                    aria-label={t('NOTEBOOK.COLOR_AUTO')}
                    title={t('NOTEBOOK.COLOR_AUTO')}
                    className={`${SWATCH} border border-dashed border-n-slate-8 bg-n-surface-panel text-n-slate-11 ${selectedOutline(value === null)}`}
                    onClick={() => onChange(null)}
                >
                    <Icon icon="i-lucide-wand-sparkles" className="size-4" />
                </button>
                {NOTE_COLORS.map(color => (
                    <button
                        key={color}
                        type="button"
                        role="radio"
                        aria-checked={value === color}
                        aria-label={t(`NOTEBOOK.COLOR_NAMES.${color}`)}
                        title={t(`NOTEBOOK.COLOR_NAMES.${color}`)}
                        className={`${SWATCH} ${NOTE_TONES[color].chip} ${selectedOutline(value === color)}`}
                        onClick={() => onChange(color)}
                    >
                        {value === color ? <Icon icon="i-lucide-check" className="size-4" /> : null}
                    </button>
                ))}
            </div>
        </div>
    );
}
