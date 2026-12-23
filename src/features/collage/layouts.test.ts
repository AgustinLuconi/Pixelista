import { describe, expect, it } from 'vitest';
import {
  assignCells,
  cellRects,
  defaultSettings,
  filterLayouts,
  grid,
  layoutById,
  layoutForCount,
  LAYOUTS,
} from './layouts';

const area = (r: { w: number; h: number }) => r.w * r.h;

describe('LAYOUTS', () => {
  it('hay 21 diseños con ids únicos, de 2 a 9 celdas', () => {
    expect(LAYOUTS).toHaveLength(21);
    expect(new Set(LAYOUTS.map((l) => l.id)).size).toBe(21);
    for (const l of LAYOUTS) {
      expect(l.cells.length).toBeGreaterThanOrEqual(2);
      expect(l.cells.length).toBeLessThanOrEqual(9);
    }
  });

  it('las celdas de cada diseño cubren todo el área sin superponerse', () => {
    for (const l of LAYOUTS) {
      const total = l.cells.reduce((s, [, , w, h]) => s + w * h, 0);
      expect(total, l.id).toBeCloseTo(1, 6);
      for (const [x, y, w, h] of l.cells) {
        expect(x).toBeGreaterThanOrEqual(-1e-9);
        expect(y).toBeGreaterThanOrEqual(-1e-9);
        expect(x + w).toBeLessThanOrEqual(1 + 1e-9);
        expect(y + h).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });
});

describe('grid', () => {
  it('arma filas de izquierda a derecha', () => {
    expect(grid(2, 2)).toEqual([
      [0, 0, 0.5, 0.5],
      [0.5, 0, 0.5, 0.5],
      [0, 0.5, 0.5, 0.5],
      [0.5, 0.5, 0.5, 0.5],
    ]);
  });
});

describe('filtros', () => {
  it('filtra por cantidad de fotos', () => {
    expect(filterLayouts('all')).toHaveLength(21);
    expect(filterLayouts('2').map((l) => l.id)).toEqual(['2h', '2v', '2b']);
    expect(filterLayouts('6').every((l) => l.cells.length >= 6)).toBe(true);
    expect(filterLayouts('4')).toHaveLength(4);
  });

  it('elige un diseño con la cantidad justa de celdas', () => {
    expect(layoutForCount(1).cells).toHaveLength(2);
    expect(layoutForCount(4).id).toBe('4g');
    expect(layoutForCount(7).cells).toHaveLength(7);
    expect(layoutForCount(20).cells).toHaveLength(9);
  });
});

describe('cellRects', () => {
  const l4 = layoutById('4g');
  if (!l4) throw new Error('falta 4g');

  it('sin espaciado ni margen las celdas cubren todo el diseño', () => {
    const r = cellRects(l4, { gap: 0, margin: 0, radius: 0 }, 1000, 800);
    expect(r[0]).toEqual({ x: 0, y: 0, w: 500, h: 400, r: 0 });
    expect(r[3]).toEqual({ x: 500, y: 400, w: 500, h: 400, r: 0 });
    expect(r.reduce((s, c) => s + area(c), 0)).toBeCloseTo(800000);
  });

  it('respeta margen y espaciado', () => {
    const r = cellRects(l4, { gap: 20, margin: 40, radius: 0 }, 1000, 1000);
    expect(r[0]?.x).toBe(40);
    expect(r[0]?.y).toBe(40);
    expect(r[0]?.w).toBe(460 - 10);
    // hueco exacto entre la primera y la segunda celda
    const a = r[0];
    const b = r[1];
    if (!a || !b) throw new Error('faltan celdas');
    expect(b.x - (a.x + a.w)).toBeCloseTo(20);
    // la última llega hasta el margen derecho e inferior
    const last = r[3];
    expect((last?.x ?? 0) + (last?.w ?? 0)).toBeCloseTo(960);
    expect((last?.y ?? 0) + (last?.h ?? 0)).toBeCloseTo(960);
  });

  it('el radio no supera la mitad del lado más corto', () => {
    const l = layoutById('3r');
    if (!l) throw new Error('falta 3r');
    const r = cellRects(l, { gap: 0, margin: 0, radius: 500 }, 900, 300);
    expect(r[0]?.r).toBe(50);
  });

  it('las celdas nunca miden menos de 4 px', () => {
    const r = cellRects(l4, { gap: 0, margin: 600, radius: 0 }, 1000, 1000);
    expect(r.every((c) => c.w >= 4 && c.h >= 4)).toBe(true);
  });

  it('ajustes por defecto proporcionales al lado menor', () => {
    expect(defaultSettings(1080, 1920)).toEqual({ gap: 16, margin: 16, radius: 0 });
  });
});

describe('assignCells', () => {
  it('cada foto se queda en su celda aunque haya celdas vacías antes', () => {
    expect(assignCells([0, 2, 3], 4)).toEqual([0, 2, 3]);
  });
  it('las que no tienen lugar en el diseño nuevo van a las celdas libres, en orden', () => {
    expect(assignCells([0, 3, 5], 4)).toEqual([0, 3, 1]);
    expect(assignCells([1, 4, 5], 3)).toEqual([1, 0, 2]);
  });
  it('si sobran fotos, quedan afuera (null)', () => {
    expect(assignCells([0, 1, 2, 3], 2)).toEqual([0, 1, null, null]);
  });
  it('celdas repetidas o inválidas no pisan a otra foto', () => {
    expect(assignCells([1, 1, NaN], 3)).toEqual([1, 0, 2]);
  });
});
