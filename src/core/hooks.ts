// Hooks para que los paneles de React sigan al editor.
import { useEffect } from 'react';
import { editor } from './editor';
import { useUI } from './store';
import type { PxObject } from './types';

/** Objeto seleccionado. El componente se vuelve a dibujar cuando cambia la selección o el objeto. */
export function useSelection(): PxObject | null {
  useUI((s) => s.selectionRev);
  return editor.mounted ? editor.getActive() : null;
}

/** Imagen seleccionada (o la única imagen del diseño). */
export function useActiveImage() {
  useUI((s) => s.selectionRev);
  useUI((s) => s.docRev);
  return editor.mounted ? editor.getActiveImage() : null;
}

/** Número que cambia con cada cambio del diseño (para listas como Capas). */
export const useDocRev = (): number => useUI((s) => s.docRev);

/** Se suscribe a un evento del editor mientras el componente está montado. */
export function useEditorEvent(type: Parameters<typeof editor.on>[0], fn: (detail: unknown) => void): void {
  useEffect(() => editor.on(type, fn), [type, fn]);
}
