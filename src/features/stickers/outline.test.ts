import { describe, expect, it } from 'vitest';
import { alphaChannel, distanceToSubject, edt1d, hexToRgb, outlineRGBA } from './outline';

describe('edt1d', () => {
  it('calcula la distancia al cuadrado al cero más cercano', () => {
    const INF = 1e20;
    const f = [INF, INF, 0, INF, INF, INF, 0];
    const n = f.length;
    const d = new Float64Array(n);
    edt1d(f, n, d, new Int32Array(n), new Float64Array(n + 1));
    expect([...d]).toEqual([4, 1, 0, 1, 4, 1, 0]);
  });
});

describe('distanceToSubject', () => {
  it('da 0 en el sujeto y la distancia euclídea afuera', () => {
    const w = 5;
    const h = 5;
    const alpha = new Uint8Array(w * h);
    alpha[2 * w + 2] = 255; // centro
    const d = distanceToSubject(alpha, w, h);
    expect(d[2 * w + 2]).toBe(0);
    expect(d[2 * w + 3]).toBe(1);
    expect(d[1 * w + 1]).toBeCloseTo(Math.SQRT2);
    expect(d[0]).toBeCloseTo(Math.sqrt(8));
    expect(d[2 * w + 0]).toBe(2);
  });

  it('usa el umbral de alfa (128)', () => {
    const alpha = Uint8Array.from([127, 0, 128]);
    const d = distanceToSubject(alpha, 3, 1);
    expect([...d]).toEqual([2, 1, 0]);
  });

  it('coincide con la fuerza bruta en una matriz al azar', () => {
    const w = 9;
    const h = 7;
    const alpha = new Uint8Array(w * h);
    let seed = 7;
    for (let i = 0; i < alpha.length; i++) {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      alpha[i] = seed % 10 === 0 ? 255 : 0;
    }
    const d = distanceToSubject(alpha, w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let best = Infinity;
        for (let yy = 0; yy < h; yy++)
          for (let xx = 0; xx < w; xx++)
            if (alpha[yy * w + xx] === 255) best = Math.min(best, Math.hypot(x - xx, y - yy));
        expect(d[y * w + x]).toBeCloseTo(best);
      }
  });
});

describe('outlineRGBA', () => {
  it('engorda el sujeto r px con el color pedido', () => {
    const w = 9;
    const h = 9;
    const alpha = new Uint8Array(w * h);
    alpha[4 * w + 4] = 255;
    const out = outlineRGBA(alpha, w, h, 2, '#ff0000');
    const a = (x: number, y: number) => out[(y * w + x) * 4 + 3];
    expect(a(4, 4)).toBe(255);
    expect(a(5, 4)).toBe(255); // a 1 px
    expect(a(6, 4)).toBe(128); // justo en el radio: medio píxel de antialias
    expect(a(7, 4)).toBe(0); // a 3 px
    expect(a(5, 5)).toBe(255); // a 1.41 px
    expect([out[(4 * w + 6) * 4], out[(4 * w + 6) * 4 + 1], out[(4 * w + 6) * 4 + 2]]).toEqual([255, 0, 0]);
    // borde suavizado: a 2.24 px queda un alfa parcial, a 2.83 px nada
    expect(a(6, 5)).toBe(67);
    expect(a(6, 6)).toBe(0);
  });

  it('con radio 0 deja solo el alfa del sujeto', () => {
    const alpha = Uint8Array.from([0, 100, 255, 0]);
    const out = outlineRGBA(alpha, 4, 1, 0, '#000000');
    expect([out[3], out[7], out[11], out[15]]).toEqual([0, 100, 255, 0]);
  });
});

describe('utilidades', () => {
  it('hexToRgb', () => {
    expect(hexToRgb('#10ff80')).toEqual([16, 255, 128]);
    expect(hexToRgb('nada')).toEqual([255, 255, 255]);
  });
  it('alphaChannel', () => {
    expect([...alphaChannel([1, 2, 3, 4, 5, 6, 7, 8], 2, 1)]).toEqual([4, 8]);
  });
});
