import { describe, expect, it } from 'vitest';
import { hasUsefulTransparency, opaqueBounds, transparentRatio } from './trim';

function rgba(w: number, h: number, opaque: [number, number][]): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (const [x, y] of opaque) d[(y * w + x) * 4 + 3] = 255;
  return d;
}

describe('opaqueBounds', () => {
  it('encuentra el rectángulo de los píxeles visibles', () => {
    const d = rgba(6, 5, [
      [1, 2],
      [4, 1],
      [3, 3],
    ]);
    expect(opaqueBounds(d, 6, 5)).toEqual({ x: 1, y: 1, w: 4, h: 3 });
  });
  it('devuelve null si está vacía', () => {
    expect(opaqueBounds(rgba(3, 3, []), 3, 3)).toBeNull();
  });
  it('ignora píxeles casi transparentes según el umbral', () => {
    const d = rgba(3, 1, [[2, 0]]);
    d[3] = 5;
    expect(opaqueBounds(d, 3, 1, 8)).toEqual({ x: 2, y: 0, w: 1, h: 1 });
    expect(opaqueBounds(d, 3, 1, 2)).toEqual({ x: 0, y: 0, w: 3, h: 1 });
  });
});

describe('transparencia', () => {
  it('cuenta la fracción transparente', () => {
    const d = rgba(4, 1, [
      [0, 0],
      [1, 0],
      [2, 0],
    ]);
    expect(transparentRatio(d)).toBe(0.25);
    expect(hasUsefulTransparency(d)).toBe(true);
  });
  it('una foto opaca no tiene transparencia útil', () => {
    const d = new Uint8ClampedArray(400 * 4).fill(255);
    d[3] = 0; // 1 de 400 = 0.25 %
    expect(hasUsefulTransparency(d)).toBe(false);
  });
});
