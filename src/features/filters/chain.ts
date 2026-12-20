// Arma la cadena de filtros (como datos) a partir del estado, y calcula el recorte. Lógica pura:
// engine.ts convierte estas descripciones en filtros de Fabric.
import { clamp } from '@/core/util';
import { compose, ID, isIdentity, lerpM, mul, type Matrix, type Op } from './matrix';
import { presetById, presetMatrix } from './presets';
import { ADJ_DEFAULT, type CropBox, type FilterState } from './state';

export type FilterSpec =
  | { type: 'ColorMatrix'; matrix: number[] }
  | { type: 'Vibrance'; vibrance: number }
  | { type: 'Convolute'; matrix: number[] }
  | { type: 'Blur'; blur: number }
  | { type: 'Noise'; noise: number }
  /** Viñeta: BlendImage 'multiply' con un degradado radial; strength 0..1. */
  | { type: 'Vignette'; strength: number };

const round = (v: number, d: number): number => +v.toFixed(d);

/**
 * Lista de filtros para un estado, en orden: color (filtro + luz y color), intensidad, nitidez,
 * desenfoque, grano y viñeta. presetOnly ignora los ajustes (para las vistas previas).
 */
export function buildFilterSpecs(st: FilterState, { presetOnly = false } = {}): FilterSpec[] {
  const a = presetOnly ? ADJ_DEFAULT : st.adjust;
  const p = presetById(st.preset);
  const t = clamp(st.amount, 0, 100) / 100;
  const list: FilterSpec[] = [];
  // 1) color: filtro elegido (mezclado con el original según la intensidad) + ajustes de luz y color
  let m: Matrix = [...ID];
  if (p.id !== 'original' && t > 0) m = lerpM(presetMatrix(p.id), t);
  const ops: Op[] = [];
  if (a.exposure) ops.push(['exposure', a.exposure / 100]);
  if (a.brightness) ops.push(['brightness', a.brightness / 100]);
  if (a.contrast) ops.push(['contrast', a.contrast / 100]);
  if (a.saturation) ops.push(['saturation', a.saturation / 100]);
  if (a.temperature) ops.push(['temperature', a.temperature / 100]);
  if (a.hue) ops.push(['hue', a.hue]);
  if (ops.length) m = mul(compose(ops), m);
  if (!isIdentity(m)) list.push({ type: 'ColorMatrix', matrix: m.map((v) => round(v, 5)) });
  // 2) intensidad (vibrance) de Fabric
  if (a.vibrance) list.push({ type: 'Vibrance', vibrance: a.vibrance / 100 });
  // 3) nitidez: convolución "sharpen"
  if (a.sharpen > 0) {
    const k = a.sharpen / 100;
    list.push({ type: 'Convolute', matrix: [0, -k, 0, -k, 1 + 4 * k, -k, 0, -k, 0].map((v) => round(v, 4)) });
  }
  // 4) desenfoque
  if (a.blur > 0) list.push({ type: 'Blur', blur: round((a.blur / 100) * 0.6, 4) });
  // 5) grano y viñeta (del ajuste + del filtro elegido)
  const ex = p.extra ?? {};
  const grain = clamp(a.grain + (ex.grain ?? 0) * t, 0, 100);
  if (grain > 0) list.push({ type: 'Noise', noise: Math.round(grain * 1.6) });
  const vig = clamp(a.vignette + (ex.vignette ?? 0) * t, 0, 100) / 100;
  if (vig > 0) list.push({ type: 'Vignette', strength: vig });
  return list;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Proporción ancho/alto de una opción de recorte ('free' = la de la imagen). */
export function ratioValue(ratio: CropBox['ratio'], W: number, H: number): number {
  if (ratio === 'free') return W / H;
  const [a = 1, b = 1] = ratio.split(':').map(Number);
  return a / b;
}

/** Rectángulo de recorte (en px del bitmap original W×H) para una configuración. */
export function cropRect(W: number, H: number, cb: CropBox): Rect {
  const r = ratioValue(cb.ratio, W, H);
  let w: number;
  let h: number;
  if (W / H > r) {
    h = H;
    w = H * r;
  } else {
    w = W;
    h = W / r;
  }
  const z = clamp(cb.zoom, 20, 100) / 100;
  w = Math.min(Math.max(8, Math.round(w * z)), W);
  h = Math.min(Math.max(8, Math.round(h * z)), H);
  return {
    x: Math.round(((W - w) * clamp(cb.x, 0, 100)) / 100),
    y: Math.round(((H - h) * clamp(cb.y, 0, 100)) / 100),
    w,
    h,
  };
}

/** Texto del deslizador "Acercar" (0 = sin recorte, 80 = 5×). */
export const formatZoom = (v: number): string => (100 / (100 - v)).toFixed(1).replace('.', ',') + '×';

/** Ángulo después de girar `deg` (redondea al múltiplo de 90 más cercano, queda en 0..359). */
export const rotateAngle = (angle: number, deg: number): number =>
  (((Math.round((angle || 0) / 90) * 90 + deg) % 360) + 360) % 360;
