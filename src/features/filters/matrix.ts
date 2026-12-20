// Matrices de color 4×5 (el formato de fabric.filters.ColorMatrix) y operaciones para componerlas.
// Lógica pura: sin Fabric ni DOM.

export type Matrix = number[];

/** Matriz identidad (no cambia la imagen). */
export const ID: readonly number[] = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
const LR = 0.2126;
const LG = 0.7152;
const LB = 0.0722;

const at = (m: readonly number[], i: number): number => m[i] ?? 0;

/** Compone dos matrices: primero `a`, después `b`. */
export function mul(b: readonly number[], a: readonly number[]): Matrix {
  const out: number[] = new Array<number>(20).fill(0);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 5; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += at(b, i * 5 + k) * at(a, k * 5 + j);
      if (j === 4) s += at(b, i * 5 + 4);
      out[i * 5 + j] = s;
    }
  }
  return out;
}

/** Mezcla la identidad con `m` (t = 0 → sin cambio, t = 1 → m completa). */
export const lerpM = (m: readonly number[], t: number): Matrix =>
  m.map((v, i) => at(ID, i) + (v - at(ID, i)) * t);

/** Escala por canal más un desplazamiento. */
export const scaleM = (r: number, g = r, b = r, o: readonly [number, number, number] = [0, 0, 0]): Matrix => [
  r,
  0,
  0,
  0,
  o[0],
  0,
  g,
  0,
  0,
  o[1],
  0,
  0,
  b,
  0,
  o[2],
  0,
  0,
  0,
  1,
  0,
];

export const isIdentity = (m: readonly number[], eps = 1e-6): boolean =>
  m.every((v, i) => Math.abs(v - at(ID, i)) <= eps);

export type RGB = readonly [number, number, number];

/** Operaciones de color. Los valores de los ajustes van de -1 a 1 (el tono, en grados). */
export const OPS = {
  brightness: (v: number) => scaleM(1, 1, 1, [v * 0.35, v * 0.35, v * 0.35]),
  contrast: (v: number) => {
    const f = v >= 0 ? 1 + v * 1.4 : 1 + v * 0.85;
    const o = 0.5 * (1 - f);
    return scaleM(f, f, f, [o, o, o]);
  },
  exposure: (v: number) => scaleM(Math.pow(2, v * 1.3)),
  saturation: (v: number) => {
    const k = 1 + v; // 0 = gris, 2 = doble
    const a = 1 - k;
    return [
      a * LR + k,
      a * LG,
      a * LB,
      0,
      0,
      a * LR,
      a * LG + k,
      a * LB,
      0,
      0,
      a * LR,
      a * LG,
      a * LB + k,
      0,
      0,
      0,
      0,
      0,
      1,
      0,
    ];
  },
  temperature: (v: number) =>
    scaleM(1 + v * 0.12, 1 + v * 0.02, 1 - v * 0.14, [v * 0.05, v * 0.01, -v * 0.04]),
  hue: (deg: number) => {
    const r = (deg * Math.PI) / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    return [
      LR + c * (1 - LR) - s * LR,
      LG - c * LG - s * LG,
      LB - c * LB + s * (1 - LB),
      0,
      0,
      LR - c * LR + s * 0.143,
      LG + c * (1 - LG) + s * 0.14,
      LB - c * LB - s * 0.283,
      0,
      0,
      LR - c * LR - s * (1 - LR),
      LG - c * LG + s * LG,
      LB + c * (1 - LB) + s * LB,
      0,
      0,
      0,
      0,
      0,
      1,
      0,
    ];
  },
  /** Levanta los negros (look mate). */
  fade: (v: number) => scaleM(1 - v, 1 - v, 1 - v, [v * 0.5, v * 0.5, v * 0.5]),
  /** Tiñe hacia un color (s: 0..1). */
  tint: ([r, g, b]: RGB, s: number) => scaleM(1 - s + s * r, 1 - s + s * g, 1 - s + s * b),
  sepia: () => [
    0.393, 0.769, 0.189, 0, 0, 0.349, 0.686, 0.168, 0, 0, 0.272, 0.534, 0.131, 0, 0, 0, 0, 0, 1, 0,
  ],
  invert: () => scaleM(-1, -1, -1, [1, 1, 1]),
  raw: (m: readonly number[]) => [...m],
} satisfies Record<string, (...args: never[]) => Matrix>;

/** Una operación: [nombre, ...argumentos]. */
export type Op =
  | ['brightness' | 'contrast' | 'exposure' | 'saturation' | 'temperature' | 'hue' | 'fade', number]
  | ['tint', RGB, number]
  | ['sepia']
  | ['invert']
  | ['raw', readonly number[]];

function opMatrix(op: Op): Matrix {
  switch (op[0]) {
    case 'tint':
      return OPS.tint(op[1], op[2]);
    case 'sepia':
      return OPS.sepia();
    case 'invert':
      return OPS.invert();
    case 'raw':
      return OPS.raw(op[1]);
    default:
      return OPS[op[0]](op[1]);
  }
}

/** Compone una lista de operaciones en una sola matriz (en orden). */
export function compose(ops: readonly Op[]): Matrix {
  let m: Matrix = [...ID];
  for (const op of ops) m = mul(opMatrix(op), m);
  return m;
}

/** Aplica la matriz a un color RGB 0..1 (útil para pruebas). */
export function applyToRGB(m: readonly number[], [r, g, b]: RGB): [number, number, number] {
  const row = (i: number) =>
    at(m, i * 5) * r + at(m, i * 5 + 1) * g + at(m, i * 5 + 2) * b + at(m, i * 5 + 4);
  return [row(0), row(1), row(2)];
}
