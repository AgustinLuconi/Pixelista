// Contorno de sticker: transformada de distancia euclídea exacta (Felzenszwalb y Huttenlocher) sobre el canal alfa.
// Lógica pura (arrays), sin canvas: se prueba con matrices chicas.

const INF = 1e20;

/** Transformada de distancia al cuadrado en una dimensión. f: entrada, d: salida, v y z: memoria de trabajo. */
export function edt1d(
  f: ArrayLike<number>,
  n: number,
  d: Float64Array,
  v: Int32Array,
  z: Float64Array,
): void {
  if (n <= 0) return;
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  const at = (i: number) => f[i] as number;
  const vk = () => v[k] as number;
  for (let q = 1; q < n; q++) {
    let s = (at(q) + q * q - (at(vk()) + vk() * vk())) / (2 * q - 2 * vk());
    while (s <= (z[k] as number)) {
      k--;
      s = (at(q) + q * q - (at(vk()) + vk() * vk())) / (2 * q - 2 * vk());
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while ((z[k + 1] as number) < q) k++;
    const dq = q - vk();
    d[q] = dq * dq + at(vk());
  }
}

/**
 * Distancia (en px) de cada píxel al píxel "sólido" más cercano (alfa >= threshold).
 * Los píxeles sólidos valen 0. Si no hay ninguno, todos quedan en un número enorme.
 */
export function distanceToSubject(
  alpha: ArrayLike<number>,
  w: number,
  h: number,
  threshold = 128,
): Float64Array {
  const grid = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = (alpha[i] as number) >= threshold ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  // columnas
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x] as number;
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y] as number;
  }
  // filas
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) f[x] = grid[o + x] as number;
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[o + x] = Math.sqrt(d[x] as number);
  }
  return grid;
}

/** Color #rrggbb → [r, g, b]. Si no es válido, blanco. */
export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1] as string, 16) : 0xffffff;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Canal alfa (un byte por píxel) a partir de datos RGBA. */
export function alphaChannel(rgba: ArrayLike<number>, w: number, h: number): Uint8Array {
  const a = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = rgba[i * 4 + 3] as number;
  return a;
}

/**
 * Capa del contorno en RGBA: el sujeto "engordado" r px, pintado de un color, con el borde suavizado
 * (medio píxel de antialias). Dentro del sujeto respeta su propio alfa.
 */
export function outlineRGBA(
  alpha: ArrayLike<number>,
  w: number,
  h: number,
  r: number,
  color: string,
): Uint8ClampedArray<ArrayBuffer> {
  const dist = distanceToSubject(alpha, w, h);
  const out = new Uint8ClampedArray(w * h * 4);
  const [cr, cg, cb] = hexToRgb(color);
  for (let i = 0; i < w * h; i++) {
    const a = Math.max((alpha[i] as number) / 255, Math.min(1, Math.max(0, r + 0.5 - (dist[i] as number))));
    if (a <= 0) continue;
    const j = i * 4;
    out[j] = cr;
    out[j + 1] = cg;
    out[j + 2] = cb;
    out[j + 3] = Math.round(a * 255);
  }
  return out;
}
