// Cálculos puros sobre píxeles RGBA: márgenes transparentes y cantidad de transparencia.

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Rectángulo mínimo que contiene los píxeles con alfa > threshold, o null si la imagen está vacía. */
export function opaqueBounds(rgba: ArrayLike<number>, w: number, h: number, threshold = 8): Bounds | null {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if ((rgba[row + x * 4 + 3] as number) > threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Fracción de píxeles bastante transparentes (alfa < 200). */
export function transparentRatio(rgba: ArrayLike<number>): number {
  const n = Math.floor(rgba.length / 4);
  if (!n) return 0;
  let t = 0;
  for (let i = 3; i < rgba.length; i += 4) if ((rgba[i] as number) < 200) t++;
  return t / n;
}

/** ¿La imagen ya trae transparencia útil? (por ejemplo, un PNG recortado). */
export const hasUsefulTransparency = (rgba: ArrayLike<number>): boolean => transparentRatio(rgba) > 0.03;
