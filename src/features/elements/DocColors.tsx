// Muestras de color: colores rápidos y "colores del diseño" (los que ya se usan en el documento).
import { useDocRev } from '@/core/hooks';
import { documentPalette } from './color';
import { designColors } from './fabricShapes';

export function Swatches({
  colors,
  current,
  labelPrefix,
  onPick,
}: {
  colors: readonly string[];
  current: string | null;
  labelPrefix: string;
  onPick: (c: string) => void;
}) {
  return (
    <div className="grid grid-cols-6 gap-1.5">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          title={c}
          aria-label={`${labelPrefix} ${c}`}
          aria-pressed={c === current}
          onClick={() => onPick(c)}
          style={{ background: c }}
          className="aspect-square min-w-0 rounded-lg border border-line p-0 aria-pressed:outline-2 aria-pressed:outline-offset-1 aria-pressed:outline-accent"
        />
      ))}
    </div>
  );
}

/** Colores que ya usa el diseño, listos para reutilizar con un toque. No se muestra si no hay ninguno. */
export function DocumentSwatches({
  current,
  onPick,
  max = 12,
}: {
  current: string | null;
  onPick: (c: string) => void;
  max?: number;
}) {
  useDocRev();
  const colors = documentPalette(designColors(), max);
  if (!colors.length) return null;
  return (
    <div className="grid gap-1.5">
      <span className="text-xs text-muted">Colores del diseño</span>
      <Swatches colors={colors} current={current} labelPrefix="Color del diseño" onPick={onPick} />
    </div>
  );
}
