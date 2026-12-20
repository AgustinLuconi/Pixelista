import { useEffect, useRef } from 'react';

/** Cuando un bloque aparece (al seleccionar algo), lo muestra arriba del panel. */
export function useScrollIntoViewOnShow(shown: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const was = useRef(shown);
  useEffect(() => {
    if (shown && !was.current) {
      const host = ref.current?.closest('.overflow-y-auto');
      host?.scrollTo({ top: 0, behavior: 'smooth' });
    }
    was.current = shown;
  }, [shown]);
  return ref;
}
