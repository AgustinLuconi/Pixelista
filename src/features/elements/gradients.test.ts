import { describe, expect, it } from 'vitest';
import { GRADIENTS, colorStops, cssGradient, gradientCoords } from './gradients';

describe('degradados', () => {
  it('hay 9 degradados con nombre único', () => {
    expect(GRADIENTS).toHaveLength(9);
    expect(new Set(GRADIENTS.map((g) => g.name)).size).toBe(9);
  });

  it('el ángulo sigue la convención de CSS', () => {
    expect(gradientCoords(180)).toEqual({ x1: 0.5, y1: 0, x2: 0.5, y2: 1 }); // hacia abajo
    expect(gradientCoords(90)).toEqual({ x1: 0, y1: 0.5, x2: 1, y2: 0.5 }); // hacia la derecha
    expect(gradientCoords(0)).toEqual({ x1: 0.5, y1: 1, x2: 0.5, y2: 0 }); // hacia arriba
    const d = gradientCoords(135);
    expect(d.x2).toBeGreaterThan(d.x1);
    expect(d.y2).toBeGreaterThan(d.y1);
  });

  it('reparte las paradas entre 0 y 1', () => {
    expect(colorStops(['#000', '#888', '#fff']).map((s) => s.offset)).toEqual([0, 0.5, 1]);
    expect(colorStops(['#000'])).toEqual([{ offset: 0, color: '#000' }]);
  });

  it('arma el CSS de la vista previa', () => {
    expect(cssGradient({ name: 'x', stops: ['#111', '#222'], angle: 45 })).toBe(
      'linear-gradient(45deg, #111, #222)',
    );
  });
});
