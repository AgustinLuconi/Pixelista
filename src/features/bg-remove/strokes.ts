// Trazos del pincel de retoque ("Recuperar" / "Borrar") guardados en erData. Lógica pura.
//
// Un trazo se guarda en coordenadas relativas a la foto (no al diseño ni a la máscara), así sigue
// valiendo después de mover, escalar o girar la imagen, de deshacer o de recargar la página:
//   { mode: 'restore' | 'erase', w: ancho / ancho de la foto, p: [x0, y0, x1, y1, …] en diezmilésimos }

export type BrushMode = 'restore' | 'erase';

export interface BgStroke {
  mode: BrushMode;
  /** Ancho del trazo relativo al ancho de la foto. */
  w: number;
  /** Puntos x, y alternados, en diezmilésimos del ancho y del alto de la foto (pueden salirse de 0..10000). */
  p: number[];
}

/** Escala de los puntos guardados (diezmilésimos). */
export const STROKE_SCALE = 10000;

/** Matriz afín 2D al estilo canvas: [a, b, c, d, e, f]. */
export type Mat2D = readonly [number, number, number, number, number, number];
type Cmd = readonly (string | number)[];

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Valida un trazo leído de un diseño guardado. */
export function isStroke(v: unknown): v is BgStroke {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    (s.mode === 'restore' || s.mode === 'erase') &&
    isNum(s.w) &&
    s.w > 0 &&
    Array.isArray(s.p) &&
    s.p.length >= 2 &&
    s.p.length % 2 === 0 &&
    s.p.every(isNum)
  );
}

/**
 * Recorre los comandos de un path (M, L, Q, C) y devuelve los puntos [x0, y0, x1, y1, …] ya transformados
 * con m. Las curvas se aproximan con `steps` segmentos rectos. offset se resta antes de transformar
 * (el pathOffset de Fabric).
 */
export function flattenPath(
  cmds: readonly Cmd[],
  m: Mat2D,
  offset: { x: number; y: number } = { x: 0, y: 0 },
  steps = 4,
): number[] {
  const out: number[] = [];
  const push = (x: number, y: number) => {
    const px = x - offset.x;
    const py = y - offset.y;
    out.push(m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]);
  };
  let cx = 0;
  let cy = 0;
  for (const c of cmds) {
    const n = (i: number) => Number(c[i]);
    switch (c[0]) {
      case 'M':
      case 'L':
        cx = n(1);
        cy = n(2);
        push(cx, cy);
        break;
      case 'Q':
        for (let k = 1; k <= steps; k++) {
          const t = k / steps;
          const u = 1 - t;
          push(u * u * cx + 2 * u * t * n(1) + t * t * n(3), u * u * cy + 2 * u * t * n(2) + t * t * n(4));
        }
        cx = n(3);
        cy = n(4);
        break;
      case 'C':
        for (let k = 1; k <= steps; k++) {
          const t = k / steps;
          const u = 1 - t;
          const a = u * u * u;
          const b = 3 * u * u * t;
          const d = 3 * u * t * t;
          const e = t * t * t;
          push(a * cx + b * n(1) + d * n(3) + e * n(5), a * cy + b * n(2) + d * n(4) + e * n(6));
        }
        cx = n(5);
        cy = n(6);
        break;
    }
  }
  return out.every(Number.isFinite) ? out : [];
}

/** Distancia del punto (px, py) al segmento a-b. */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Simplifica una polilínea [x0, y0, …] (Ramer–Douglas–Peucker) con tolerancia tol. */
export function simplify(pts: readonly number[], tol: number): number[] {
  const n = pts.length / 2;
  if (n <= 2) return [...pts];
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let max = -1;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = segDist(
        pts[i * 2]!,
        pts[i * 2 + 1]!,
        pts[a * 2]!,
        pts[a * 2 + 1]!,
        pts[b * 2]!,
        pts[b * 2 + 1]!,
      );
      if (d > max) {
        max = d;
        idx = i;
      }
    }
    if (idx > 0 && max > tol) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 2]!, pts[i * 2 + 1]!);
  return out;
}

/**
 * Arma un trazo para guardar a partir de un path del pincel.
 * m: espacio propio del path → píxeles del bitmap de la foto (bw × bh); widthPx: ancho en esos píxeles.
 * maxSide: lado de la máscara en la que se va a dibujar (define cuánto se puede simplificar).
 */
export function encodeStroke(
  cmds: readonly Cmd[],
  m: Mat2D,
  offset: { x: number; y: number },
  bw: number,
  bh: number,
  widthPx: number,
  mode: BrushMode,
  maxSide = 1024,
): BgStroke | null {
  const pts = flattenPath(cmds, m, offset);
  if (pts.length < 2 || !(bw > 0) || !(bh > 0) || !(widthPx > 0)) return null;
  // Un cuarto de píxel de la máscara de trabajo: no se nota y reduce mucho los puntos guardados.
  const tol = (Math.max(bw, bh) / maxSide) * 0.25;
  const x0 = pts[0]!;
  const y0 = pts[1]!;
  // Un toque sin arrastrar (o casi): se guarda un solo punto y se dibuja redondo.
  const dot = pts.every((v, i) => Math.abs(v - (i % 2 ? y0 : x0)) <= tol);
  const simple = dot ? [x0, y0] : simplify(pts, tol);
  const p = simple.map((v, i) => Math.round((v / (i % 2 ? bh : bw)) * STROKE_SCALE));
  return { mode, w: Math.round((widthPx / bw) * 1e6) / 1e6, p };
}

/** Lo mínimo del contexto 2D que usa drawStrokes (para poder probarlo sin canvas). */
export interface StrokeCtx {
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  lineWidth: number;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  fillStyle: string | CanvasGradient | CanvasPattern;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  stroke(): void;
  fill(): void;
}

/** Dibuja los trazos sobre una máscara gris de w × h (blanco = recuperar, negro = borrar). */
export function drawStrokes(g: StrokeCtx, strokes: readonly BgStroke[], w: number, h: number): void {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const s of strokes) {
    const color = s.mode === 'restore' ? '#ffffff' : '#000000';
    const x = (i: number) => (s.p[i * 2]! / STROKE_SCALE) * w;
    const y = (i: number) => (s.p[i * 2 + 1]! / STROKE_SCALE) * h;
    const n = s.p.length / 2;
    const lw = Math.max(1, s.w * w);
    g.beginPath();
    if (n === 1) {
      // un toque sin arrastrar: un punto redondo
      g.fillStyle = color;
      g.arc(x(0), y(0), lw / 2, 0, Math.PI * 2);
      g.fill();
      continue;
    }
    g.strokeStyle = color;
    g.lineWidth = lw;
    g.moveTo(x(0), y(0));
    for (let i = 1; i < n; i++) g.lineTo(x(i), y(i));
    g.stroke();
  }
}
