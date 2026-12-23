import { useUI } from '@/core/store';

const TEXT = { saving: 'Guardando…', saved: 'Guardado', error: 'Sin guardar' } as const;

/** Muestra si el diseño ya quedó guardado en el navegador. */
export function SaveStatus({ className = '' }: { className?: string }) {
  const state = useUI((s) => s.saveState);
  if (!state) return null;
  return (
    <span
      data-testid="save-status"
      className={`text-xs whitespace-nowrap ${state === 'error' ? 'text-err' : 'text-muted'} ${className}`}
    >
      {TEXT[state]}
    </span>
  );
}
