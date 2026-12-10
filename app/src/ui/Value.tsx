import { useLanguage } from '../i18n/LanguageContext';
import type { ValueUnit } from '../model/drill';
import { formatValue } from '../model/format';
import { AnimatedNumber } from './AnimatedNumber';

/** A value with animated number and unit: "1.840 t" or "0,64 Mio €". */
export function Value({ value, unit, className }: { value: number; unit: ValueUnit; className?: string }) {
  const { language } = useLanguage();
  const f = formatValue(value, unit, language);
  return (
    <span className={`value ${className ?? ''}`}>
      <span className="value-number">
        <AnimatedNumber value={value} format={(v) => formatValue(v, unit, language).number} />
      </span>
      <span className="value-unit">{unit === 'co2e' ? `${f.unit} CO₂e` : f.unit}</span>
    </span>
  );
}
