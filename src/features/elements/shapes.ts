// Figuras de la herramienta "Formas", dibujadas en una caja de 100 × 100. Datos puros (sin Fabric).

export type Point = readonly [number, number];

export interface ShapeDef {
  id: string;
  name: string;
  /** Polígono (puntos en la caja de 100 × 100). */
  points?: readonly Point[];
  /** Trazado SVG en la caja de 100 × 100. */
  d?: string;
  /** Vista previa SVG propia (figuras que Fabric arma con clases propias: rect, círculo, línea…). */
  svg?: string;
}

/** Puntos de una estrella de n puntas centrada en (50, 50). */
export function starPoints(n: number, outer: number, inner: number): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rad = i % 2 ? inner : outer;
    pts.push([50 + rad * Math.cos(a), 50 + rad * Math.sin(a)]);
  }
  return pts;
}

/** Puntos de un polígono regular de n lados centrado en (50, 50). */
export function polyPoints(n: number, radius: number): Point[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i * 2 * Math.PI) / n;
    return [50 + radius * Math.cos(a), 50 + radius * Math.sin(a)] as const;
  });
}

export const SHAPES: readonly ShapeDef[] = [
  { id: 'rect', name: 'Rectángulo', svg: '<rect x="10" y="22" width="80" height="56"/>' },
  {
    id: 'rounded',
    name: 'Rectángulo redondeado',
    svg: '<rect x="10" y="22" width="80" height="56" rx="14"/>',
  },
  { id: 'circle', name: 'Círculo', svg: '<circle cx="50" cy="50" r="38"/>' },
  { id: 'triangle', name: 'Triángulo', svg: '<polygon points="50,12 90,86 10,86"/>' },
  { id: 'star', name: 'Estrella', points: starPoints(5, 50, 20) },
  {
    id: 'heart',
    name: 'Corazón',
    d: 'M50 88 C22 70 4 52 4 31 C4 15 16 4 30 4 C40 4 47 10 50 18 C53 10 60 4 70 4 C84 4 96 15 96 31 C96 52 78 70 50 88 Z',
  },
  {
    id: 'arrow',
    name: 'Flecha',
    points: [
      [0, 32],
      [58, 32],
      [58, 12],
      [100, 50],
      [58, 88],
      [58, 68],
      [0, 68],
    ],
  },
  {
    id: 'line',
    name: 'Línea',
    svg: '<line x1="10" y1="50" x2="90" y2="50" stroke-width="8" stroke-linecap="round" fill="none"/>',
  },
  {
    id: 'bubble',
    name: 'Globo de diálogo',
    d: 'M14 4 H86 Q98 4 98 16 V58 Q98 70 86 70 H44 L24 92 L28 70 H14 Q2 70 2 58 V16 Q2 4 14 4 Z',
  },
  { id: 'hexagon', name: 'Hexágono', points: polyPoints(6, 50) },
  {
    id: 'diamond',
    name: 'Rombo',
    points: [
      [50, 0],
      [100, 50],
      [50, 100],
      [0, 50],
    ],
  },
  {
    id: 'cloud',
    name: 'Nube',
    d: 'M26 78 C10 78 2 68 2 57 C2 45 12 37 24 38 C25 24 37 14 51 14 C63 14 73 22 76 33 C89 33 98 43 98 56 C98 68 89 78 76 78 Z',
  },
];

/** Nombre legible de una figura por su id (para la lista de capas). */
export const shapeName = (id: string): string | undefined => SHAPES.find((s) => s.id === id)?.name;

/** Colores rápidos para figuras y fondo. */
export const QUICK_COLORS = [
  '#ff4f7b',
  '#ff8a3d',
  '#ffd23f',
  '#3ddc97',
  '#00b4d8',
  '#4361ee',
  '#8338ec',
  '#111111',
  '#6c757d',
  '#ffffff',
  '#f1e3d3',
  '#2b2d42',
] as const;

/** Contenido SVG de la vista previa (para el panel). */
export function previewInner(def: ShapeDef): string {
  if (def.svg) return def.svg;
  if (def.points)
    return `<polygon points="${def.points.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}"/>`;
  if (def.d) return `<path d="${def.d}"/>`;
  return '';
}

/** Tamaño de referencia del diseño (media geométrica de ancho y alto, acotada). */
export function designScale(width: number, height: number): number {
  return Math.min(6000, Math.max(200, Math.sqrt(width * height)));
}

/**
 * Lugar para un objeto nuevo: el pedido, o corrido en diagonal si ya hay otro justo ahí
 * (así agregar dos veces el mismo título no deja uno tapando al otro).
 */
export function cascadeSpot(
  base: { left: number; top: number },
  taken: readonly { left: number; top: number }[],
  step: number,
  maxSteps = 8,
): { left: number; top: number } {
  const near = (a: { left: number; top: number }, b: { left: number; top: number }) =>
    Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1;
  for (let k = 0; k <= maxSteps; k++) {
    const spot = { left: base.left + k * step, top: base.top + k * step };
    if (!taken.some((t) => near(t, spot))) return spot;
  }
  return base;
}
