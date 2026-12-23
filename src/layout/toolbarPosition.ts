// Dónde va la barra de acciones de la selección (lógica pura).

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const GAP = 12;
/** Arriba hay que dejar libre el control para girar, que Fabric dibuja a unos 40 px del borde (más su tamaño en pantallas táctiles). */
const GAP_ABOVE = 64;
const MARGIN = 8;

/**
 * Arriba de la selección y centrada; si no entra arriba, abajo; si tampoco, pegada arriba del área.
 * Nunca se sale por los costados. `area` es el tamaño del área del lienzo y `bar`, el de la barra.
 */
export function toolbarPosition(
  sel: Rect,
  area: { w: number; h: number },
  bar: { w: number; h: number },
): { left: number; top: number; placement: 'above' | 'below' | 'inside' } {
  const maxLeft = Math.max(MARGIN, area.w - bar.w - MARGIN);
  const left = Math.min(maxLeft, Math.max(MARGIN, sel.left + sel.width / 2 - bar.w / 2));
  const above = sel.top - GAP_ABOVE - bar.h;
  if (above >= MARGIN) return { left, top: above, placement: 'above' };
  const below = sel.top + sel.height + GAP;
  if (below + bar.h <= area.h - MARGIN) return { left, top: below, placement: 'below' };
  return { left, top: MARGIN, placement: 'inside' };
}
