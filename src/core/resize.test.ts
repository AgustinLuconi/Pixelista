import { describe, expect, it } from 'vitest';
import { adaptBox, coversDesign } from './resize';

const square = { w: 1000, h: 1000 };
const wide = { w: 2000, h: 1000 };

describe('adaptar el diseño a otro tamaño', () => {
  it('escala todo igual y mantiene las distancias entre objetos', () => {
    const a = adaptBox({ cx: 300, cy: 500, w: 100, h: 100 }, square, wide);
    const b = adaptBox({ cx: 700, cy: 500, w: 100, h: 100 }, square, wide);
    expect(a.scale).toBe(1);
    expect(b.cx - a.cx).toBe(400);
    // el bloque queda centrado en el diseño nuevo
    expect((a.cx + b.cx) / 2).toBe(1000);
  });

  it('al achicar, nada se sale del diseño', () => {
    const r = adaptBox({ cx: 100, cy: 100, w: 200, h: 200 }, square, { w: 1000, h: 500 });
    expect(r.scale).toBe(0.5);
    expect(r.cx - (200 * r.scale) / 2).toBeGreaterThanOrEqual(0);
    expect(r.cy - (200 * r.scale) / 2).toBeGreaterThanOrEqual(0);
  });

  it('un fondo se agranda hasta cubrir el diseño nuevo', () => {
    const bg = { cx: 500, cy: 500, w: 1000, h: 1000 };
    expect(coversDesign(bg, square)).toBe(true);
    const r = adaptBox(bg, square, wide);
    expect(r.scale).toBe(2);
    expect(1000 * r.scale).toBeGreaterThanOrEqual(wide.w);
    expect(r.cx).toBe(1000);
    expect(r.cy).toBe(500);
  });
});
