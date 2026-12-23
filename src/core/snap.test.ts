import { describe, expect, it } from 'vitest';
import { snapBox } from './snap';

const design = { w: 1000, h: 800 };

describe('imán al mover', () => {
  it('pega el centro del objeto al centro del diseño', () => {
    const s = snapBox({ left: 447, top: 100, width: 100, height: 50 }, design, 6);
    expect(s.dx).toBe(3);
    expect(s.guidesX).toEqual([500]);
    expect(s.dy).toBe(0);
    expect(s.guidesY).toEqual([]);
  });

  it('pega los bordes del objeto a los bordes del diseño', () => {
    const s = snapBox({ left: 4, top: 745, width: 100, height: 50 }, design, 6);
    expect(s.dx).toBe(-4);
    expect(s.dy).toBe(5);
    expect(s.guidesY).toEqual([800]);
  });

  it('lejos de todo no mueve nada', () => {
    const s = snapBox({ left: 200, top: 200, width: 100, height: 100 }, design, 6);
    expect(s).toEqual({ dx: 0, dy: 0, guidesX: [], guidesY: [] });
  });
});
