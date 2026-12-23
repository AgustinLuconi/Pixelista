// Cómo se acomoda cada objeto al cambiar el tamaño del diseño ("Adaptar el actual"). Lógica pura.

export interface Size {
  w: number;
  h: number;
}

/** Caja de un objeto en el diseño: centro y tamaño visibles. */
export interface Box {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/** Un objeto que tapa casi todo el diseño se trata como fondo. */
export const coversDesign = (box: Box, size: Size): boolean =>
  box.w >= size.w * 0.98 && box.h >= size.h * 0.98;

/**
 * Nuevo centro y factor de escala de un objeto. Todo se escala igual (sin estirar) y el diseño queda centrado,
 * así los objetos mantienen sus distancias entre sí. Los fondos se agrandan hasta cubrir el diseño nuevo.
 */
export function adaptBox(box: Box, from: Size, to: Size): { cx: number; cy: number; scale: number } {
  const sx = to.w / from.w;
  const sy = to.h / from.h;
  const scale = coversDesign(box, from) ? Math.max(sx, sy) : Math.min(sx, sy);
  return {
    cx: to.w / 2 + (box.cx - from.w / 2) * scale,
    cy: to.h / 2 + (box.cy - from.h / 2) * scale,
    scale,
  };
}
