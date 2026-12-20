import { describe, expect, it } from 'vitest';
import {
  QUICK_COLORS,
  SHAPES,
  cascadeSpot,
  designScale,
  polyPoints,
  previewInner,
  shapeName,
  starPoints,
} from './shapes';

describe('figuras', () => {
  it('hay 12 figuras con ids únicos y algo para dibujar', () => {
    expect(SHAPES).toHaveLength(12);
    expect(new Set(SHAPES.map((s) => s.id)).size).toBe(12);
    for (const s of SHAPES) expect(previewInner(s)).toMatch(/^<(rect|circle|polygon|path|line)/);
  });

  it('la estrella alterna radio exterior e interior empezando arriba', () => {
    const pts = starPoints(5, 50, 20);
    expect(pts).toHaveLength(10);
    expect(pts[0]?.[0]).toBeCloseTo(50);
    expect(pts[0]?.[1]).toBeCloseTo(0);
    const [x, y] = pts[1] ?? [0, 0];
    expect(Math.hypot(x - 50, y - 50)).toBeCloseTo(20);
  });

  it('el hexágono tiene 6 puntos a la misma distancia del centro', () => {
    const pts = polyPoints(6, 50);
    expect(pts).toHaveLength(6);
    for (const [x, y] of pts) expect(Math.hypot(x - 50, y - 50)).toBeCloseTo(50);
  });

  it('la vista previa de un polígono redondea a un decimal', () => {
    const hex = SHAPES.find((s) => s.id === 'hexagon');
    expect(hex && previewInner(hex)).toContain('100.0,50.0');
  });

  it('nombres y colores rápidos', () => {
    expect(shapeName('heart')).toBe('Corazón');
    expect(shapeName('nada')).toBeUndefined();
    expect(QUICK_COLORS).toHaveLength(12);
  });

  it('la escala del diseño es la media geométrica acotada', () => {
    expect(designScale(1080, 1080)).toBe(1080);
    expect(designScale(10, 10)).toBe(200);
    expect(designScale(10000, 10000)).toBe(6000);
  });
});

describe('cascadeSpot', () => {
  it('usa el lugar pedido si está libre', () => {
    expect(cascadeSpot({ left: 100, top: 50 }, [{ left: 300, top: 50 }], 20)).toEqual({ left: 100, top: 50 });
  });
  it('se corre en diagonal mientras haya algo justo ahí', () => {
    const taken = [
      { left: 100, top: 50 },
      { left: 120.4, top: 70.2 },
    ];
    expect(cascadeSpot({ left: 100, top: 50 }, taken, 20)).toEqual({ left: 140, top: 90 });
  });
  it('si todo está ocupado vuelve al lugar pedido', () => {
    const taken = Array.from({ length: 10 }, (_, k) => ({ left: k * 10, top: k * 10 }));
    expect(cascadeSpot({ left: 0, top: 0 }, taken, 10, 3)).toEqual({ left: 0, top: 0 });
  });
});
