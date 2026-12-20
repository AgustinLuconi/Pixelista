import { describe, expect, it } from 'vitest';
import { apply, invert, multiply, strokeToBitmap, type Mat2D } from './mask';

const translate = (x: number, y: number): Mat2D => [1, 0, 0, 1, x, y];
const scale = (sx: number, sy: number): Mat2D => [sx, 0, 0, sy, 0, 0];
const rotate = (deg: number): Mat2D => {
  const a = (deg * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0];
};

describe('matrices', () => {
  it('invert deshace la transformación', () => {
    const M = multiply(translate(30, -4), multiply(rotate(33), scale(2, -0.5)));
    const I = multiply(M, invert(M));
    const id = [1, 0, 0, 1, 0, 0];
    I.forEach((v, i) => expect(v).toBeCloseTo(id[i]!));
  });
});

describe('strokeToBitmap', () => {
  // Imagen de 200×100 visibles, recortada desde (40, 20) de un bitmap más grande, escalada,
  // girada 30° y espejada, con su centro en (500, 300) del diseño.
  const imgM = multiply(translate(500, 300), multiply(rotate(30), scale(-1.5, 1.5)));
  const img = { calcTransformMatrix: () => imgM, cropX: 40, cropY: 20, width: 200, height: 100 };
  /** Del bitmap al diseño, como lo dibuja Fabric. */
  const bitmapToDesign = (bx: number, by: number) => apply(imgM, bx - 40 - 100, by - 20 - 50);

  it('lleva los puntos del trazo a los píxeles del bitmap', () => {
    // trazo: su espacio propio es el del path menos pathOffset, ubicado en el diseño por su matriz
    const pathOffset = { x: 480, y: 290 };
    const strokeM = translate(480, 290);
    const stroke = { calcTransformMatrix: () => strokeM, path: [], pathOffset, strokeWidth: 10 };
    const M = strokeToBitmap(img, stroke);
    for (const [bx, by] of [
      [40, 20],
      [140, 70],
      [239, 119],
      [100, 33],
    ] as const) {
      const [dx, dy] = bitmapToDesign(bx, by);
      const [rx, ry] = apply(M, dx - pathOffset.x, dy - pathOffset.y);
      expect(rx).toBeCloseTo(bx, 6);
      expect(ry).toBeCloseTo(by, 6);
    }
  });

  it('sin recorte ni giro, el centro del diseño cae en el centro del bitmap', () => {
    const plain = { calcTransformMatrix: () => translate(100, 100), width: 50, height: 40 };
    const stroke = {
      calcTransformMatrix: () => translate(100, 100),
      path: [],
      pathOffset: { x: 0, y: 0 },
      strokeWidth: 1,
    };
    expect(apply(strokeToBitmap(plain, stroke), 0, 0)).toEqual([25, 20]);
  });
});
