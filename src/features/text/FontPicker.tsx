import { useState } from 'react';
import { cx } from '@/ui/cx';
import { Icon } from '@/ui/icons';
import { FONT_FALLBACK } from './fonts';

/**
 * Selector de fuente con cada opción escrita en su propia letra. Reemplaza al <select> nativo, que en el
 * celular abre la lista del sistema y muestra todas las fuentes iguales.
 */
export function FontPicker({
  value,
  options,
  onChange,
}: {
  value: string;
  options: readonly string[];
  onChange: (font: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const face = (f: string) => ({ fontFamily: `"${f}"${FONT_FALLBACK}` });
  return (
    <div className="grid gap-1.5">
      <span className="text-xs text-muted">Fuente</span>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Fuente: ${value}`}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg border border-line bg-panel2 px-2.5 py-2 text-left text-base hover:border-[#44444f]"
      >
        <span className="truncate" style={face(value)}>
          {value}
        </span>
        <Icon name={open ? 'up' : 'down'} className="size-4 text-muted" />
      </button>
      {open && (
        <div role="group" aria-label="Fuentes" className="grid grid-cols-2 gap-1.5">
          {options.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={f === value}
              title={f}
              onClick={() => {
                onChange(f);
                setOpen(false);
              }}
              className={cx(
                'min-h-[40px] truncate rounded-lg border border-line bg-panel2 px-2 text-left text-[15px] hover:border-[#44444f]',
                'aria-pressed:border-accent aria-pressed:bg-accent-soft',
              )}
              style={face(f)}
            >
              {f}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
