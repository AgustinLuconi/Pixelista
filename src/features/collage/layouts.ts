// Diseños de collage y geometría de sus celdas (lógica pura, sin Fabric).
import type { FrameGeo } from '@/lib/photofit';

/** Celda como fracciones [x, y, ancho, alto] del área útil. */
export type CellFrac = readonly [x: number, y: number, w: number, h: number];

export interface CollageLayout {
  id: string;
  name: string;
  cells: readonly CellFrac[];
}

export interface CollageSettings {
  gap: number;
  margin: number;
  radius: number;
}

const third = 1 / 3;

/** Cuadrícula regular de cols × rows. */
export function grid(cols: number, rows: number): CellFrac[] {
  const out: CellFrac[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) out.push([c / cols, r / rows, 1 / cols, 1 / rows]);
  return out;
}

export const LAYOUTS: readonly CollageLayout[] = [
  { id: '2h', name: '2 lado a lado', cells: grid(2, 1) },
  { id: '2v', name: '2 apiladas', cells: grid(1, 2) },
  {
    id: '2b',
    name: 'Grande y angosta',
    cells: [
      [0, 0, 2 * third, 1],
      [2 * third, 0, third, 1],
    ],
  },
  { id: '3c', name: '3 columnas', cells: grid(3, 1) },
  { id: '3r', name: '3 filas', cells: grid(1, 3) },
  {
    id: '3l',
    name: '1 grande + 2',
    cells: [
      [0, 0, 0.5, 1],
      [0.5, 0, 0.5, 0.5],
      [0.5, 0.5, 0.5, 0.5],
    ],
  },
  {
    id: '3t',
    name: 'Arriba grande + 2',
    cells: [
      [0, 0, 1, 0.5],
      [0, 0.5, 0.5, 0.5],
      [0.5, 0.5, 0.5, 0.5],
    ],
  },
  { id: '4g', name: '2 × 2', cells: grid(2, 2) },
  {
    id: '4l',
    name: '1 grande + 3',
    cells: [
      [0, 0, 2 * third, 1],
      [2 * third, 0, third, third],
      [2 * third, third, third, third],
      [2 * third, 2 * third, third, third],
    ],
  },
  {
    id: '4t',
    name: '1 arriba + 3',
    cells: [
      [0, 0, 1, 0.6],
      [0, 0.6, third, 0.4],
      [third, 0.6, third, 0.4],
      [2 * third, 0.6, third, 0.4],
    ],
  },
  {
    id: '4m',
    name: 'Mosaico de 4',
    cells: [
      [0, 0, 0.6, 0.5],
      [0.6, 0, 0.4, 0.5],
      [0, 0.5, 0.4, 0.5],
      [0.4, 0.5, 0.6, 0.5],
    ],
  },
  {
    id: '5a',
    name: '2 + 3',
    cells: [
      [0, 0, 0.5, 0.5],
      [0.5, 0, 0.5, 0.5],
      [0, 0.5, third, 0.5],
      [third, 0.5, third, 0.5],
      [2 * third, 0.5, third, 0.5],
    ],
  },
  {
    id: '5m',
    name: '1 grande + 4',
    cells: [
      [0, 0, 0.5, 1],
      [0.5, 0, 0.25, 0.5],
      [0.75, 0, 0.25, 0.5],
      [0.5, 0.5, 0.25, 0.5],
      [0.75, 0.5, 0.25, 0.5],
    ],
  },
  { id: '6g', name: '3 × 2', cells: grid(3, 2) },
  { id: '6v', name: '2 × 3', cells: grid(2, 3) },
  {
    id: '6m',
    name: '1 grande + 5',
    cells: [
      [0, 0, 2 * third, 2 * third],
      [2 * third, 0, third, third],
      [2 * third, third, third, third],
      [0, 2 * third, third, third],
      [third, 2 * third, third, third],
      [2 * third, 2 * third, third, third],
    ],
  },
  {
    id: '7m',
    name: 'Mosaico de 7',
    cells: [
      [0, 0, 0.5, 0.5],
      [0.5, 0, 0.5, 0.5],
      [0, 0.5, 0.25, 0.5],
      [0.25, 0.5, 0.25, 0.25],
      [0.25, 0.75, 0.25, 0.25],
      [0.5, 0.5, 0.25, 0.5],
      [0.75, 0.5, 0.25, 0.5],
    ],
  },
  { id: '8g', name: '4 × 2', cells: grid(4, 2) },
  {
    id: '8m',
    name: '2 grandes + 6',
    cells: [
      [0, 0, 0.5, 0.5],
      [0.5, 0, 0.5, 0.5],
      ...grid(3, 2).map(([x, y, w, h]): CellFrac => [x, 0.5 + y / 2, w, h / 2]),
    ],
  },
  { id: '9g', name: '3 × 3', cells: grid(3, 3) },
  {
    id: '9m',
    name: 'Mosaico de 9',
    cells: [
      [0, 0, 0.5, 0.5],
      [0.5, 0, 0.25, 0.25],
      [0.75, 0, 0.25, 0.25],
      [0.5, 0.25, 0.25, 0.25],
      [0.75, 0.25, 0.25, 0.25],
      [0, 0.5, 0.25, 0.5],
      [0.25, 0.5, 0.25, 0.5],
      [0.5, 0.5, 0.5, 0.25],
      [0.5, 0.75, 0.5, 0.25],
    ],
  },
];

/** Diseño por defecto (2 × 2). */
export const DEFAULT_LAYOUT = LAYOUTS.find((l) => l.id === '4g') as CollageLayout;

export const layoutById = (id: string | null | undefined): CollageLayout | undefined =>
  LAYOUTS.find((l) => l.id === id);

/** Filtro por cantidad de fotos. */
export type CountFilter = 'all' | '2' | '3' | '4' | '5' | '6';
export const COUNT_FILTERS: readonly (readonly [CountFilter, string])[] = [
  ['all', 'Todos'],
  ['2', '2'],
  ['3', '3'],
  ['4', '4'],
  ['5', '5'],
  ['6', '6+'],
];

export function filterLayouts(filter: CountFilter): CollageLayout[] {
  return LAYOUTS.filter((l) =>
    filter === 'all' ? true : filter === '6' ? l.cells.length >= 6 : l.cells.length === Number(filter),
  );
}

/** Diseño con la cantidad justa de celdas para n fotos (entre 2 y 9). */
export function layoutForCount(n: number): CollageLayout {
  const k = Math.min(9, Math.max(2, Math.round(n)));
  return (
    LAYOUTS.find((l) => l.cells.length === k) ?? LAYOUTS.find((l) => l.cells.length >= k) ?? DEFAULT_LAYOUT
  );
}

/** Tamaños rápidos del collage. */
export const COLLAGE_SIZES = [
  { id: 'square', name: 'Cuadrado', w: 1080, h: 1080 },
  { id: 'portrait', name: 'Vertical', w: 1080, h: 1350 },
  { id: 'story', name: 'Historia', w: 1080, h: 1920 },
  { id: 'landscape', name: 'Horizontal', w: 1920, h: 1080 },
] as const;
export type CollageSizeId = (typeof COLLAGE_SIZES)[number]['id'];

/** Ajustes por defecto según el tamaño del diseño. */
export function defaultSettings(W: number, H: number): CollageSettings {
  const m = Math.min(W, H);
  return { gap: Math.round(m * 0.015), margin: Math.round(m * 0.015), radius: 0 };
}

/**
 * Geometría en px de cada celda. El margen rodea todo; el espaciado se reparte mitad y mitad
 * entre celdas vecinas (los bordes exteriores no llevan espaciado).
 */
export function cellRects(layout: CollageLayout, s: CollageSettings, W: number, H: number): FrameGeo[] {
  const { gap, margin, radius } = s;
  const iw = W - 2 * margin;
  const ih = H - 2 * margin;
  const e = 1e-6;
  return layout.cells.map(([fx, fy, fw, fh]) => {
    const x0 = margin + fx * iw + (fx > e ? gap / 2 : 0);
    const y0 = margin + fy * ih + (fy > e ? gap / 2 : 0);
    const x1 = margin + (fx + fw) * iw - (fx + fw < 1 - e ? gap / 2 : 0);
    const y1 = margin + (fy + fh) * ih - (fy + fh < 1 - e ? gap / 2 : 0);
    const w = Math.max(4, x1 - x0);
    const h = Math.max(4, y1 - y0);
    return { x: x0, y: y0, w, h, r: Math.min(radius, w / 2, h / 2) };
  });
}

/**
 * Celda de cada foto al rearmar el collage (photoCells: la celda que tenía cada foto, en orden).
 * Cada foto conserva su celda si existe en el diseño nuevo; las demás van a las celdas libres en orden.
 * null: la foto no entra.
 */
export function assignCells(photoCells: readonly number[], cellCount: number): (number | null)[] {
  const out: (number | null)[] = photoCells.map(() => null);
  const used = new Set<number>();
  photoCells.forEach((c, i) => {
    if (Number.isInteger(c) && c >= 0 && c < cellCount && !used.has(c)) {
      out[i] = c;
      used.add(c);
    }
  });
  let free = 0;
  out.forEach((c, i) => {
    if (c !== null) return;
    while (free < cellCount && used.has(free)) free++;
    if (free < cellCount) {
      out[i] = free;
      used.add(free);
    }
  });
  return out;
}
