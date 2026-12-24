import { useSyncExternalStore } from 'react';

/** Mismo corte que `md:` de Tailwind: por debajo, la app usa la disposición de celular. */
const query = () => window.matchMedia('(min-width: 48rem)');

export const isPhone = (): boolean => !query().matches;

function subscribe(fn: () => void): () => void {
  const mq = query();
  mq.addEventListener('change', fn);
  return () => mq.removeEventListener('change', fn);
}

/** Verdadero en la disposición de celular; se actualiza al girar o cambiar el tamaño de la ventana. */
export const usePhone = (): boolean => useSyncExternalStore(subscribe, isPhone);
