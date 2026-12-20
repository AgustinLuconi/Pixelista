// Máscara del borrador: lleva los trazos del pincel (coordenadas del diseño) a los píxeles del bitmap
// de la imagen, teniendo en cuenta posición, escala, ángulo, espejo y recorte.

/** Matriz afín 2D al estilo canvas/Fabric: [a, b, c, d, e, f]. */
export type Mat2D = [number, number, number, number, number, number];

export function multiply(A: Mat2D, B: Mat2D): Mat2D {
  return [
    A[0] * B[0] + A[2] * B[1],
    A[1] * B[0] + A[3] * B[1],
    A[0] * B[2] + A[2] * B[3],
    A[1] * B[2] + A[3] * B[3],
    A[0] * B[4] + A[2] * B[5] + A[4],
    A[1] * B[4] + A[3] * B[5] + A[5],
  ];
}

export function invert(M: Mat2D): Mat2D {
  const det = M[0] * M[3] - M[1] * M[2];
  if (!det) throw new Error('Transformación no invertible');
  const a = M[3] / det;
  const b = -M[1] / det;
  const c = -M[2] / det;
  const d = M[0] / det;
  return [a, b, c, d, -(a * M[4] + c * M[5]), -(b * M[4] + d * M[5])];
}

export const apply = (M: Mat2D, x: number, y: number): [number, number] => [
  M[0] * x + M[2] * y + M[4],
  M[1] * x + M[3] * y + M[5],
];

/** Lo mínimo que hace falta de la imagen de Fabric. */
export interface ImageLike {
  calcTransformMatrix(): number[];
  cropX?: number;
  cropY?: number;
  width: number;
  height: number;
}

/** Lo mínimo que hace falta de un trazo (fabric.Path). */
export interface StrokeLike {
  calcTransformMatrix(): number[];
  path: readonly (readonly (string | number)[])[];
  pathOffset: { x: number; y: number };
  strokeWidth: number;
}

/** Matriz: espacio propio del trazo (sin pathOffset) → píxeles del bitmap original de la imagen. */
export function strokeToBitmap(img: ImageLike, stroke: StrokeLike): Mat2D {
  // diseño → espacio del objeto (centro en 0,0) → píxeles del bitmap (con recorte)
  const inv = invert(img.calcTransformMatrix() as Mat2D);
  const toBitmap: Mat2D = [1, 0, 0, 1, (img.cropX ?? 0) + img.width / 2, (img.cropY ?? 0) + img.height / 2];
  return multiply(toBitmap, multiply(inv, stroke.calcTransformMatrix() as Mat2D));
}

/** Dibuja el recorrido de un trazo en un contexto ya transformado. */
function tracePath(g: CanvasRenderingContext2D, p: StrokeLike): void {
  const ox = p.pathOffset.x;
  const oy = p.pathOffset.y;
  const n = (s: readonly (string | number)[], i: number) => Number(s[i]);
  g.beginPath();
  for (const s of p.path) {
    switch (s[0]) {
      case 'M':
        g.moveTo(n(s, 1) - ox, n(s, 2) - oy);
        break;
      case 'L':
        g.lineTo(n(s, 1) - ox, n(s, 2) - oy);
        break;
      case 'Q':
        g.quadraticCurveTo(n(s, 1) - ox, n(s, 2) - oy, n(s, 3) - ox, n(s, 4) - oy);
        break;
      case 'C':
        g.bezierCurveTo(n(s, 1) - ox, n(s, 2) - oy, n(s, 3) - ox, n(s, 4) - oy, n(s, 5) - ox, n(s, 6) - oy);
        break;
      case 'Z':
      case 'z':
        g.closePath();
        break;
    }
  }
}

/**
 * Arma la máscara (blanco = borrar) del tamaño del bitmap original de la imagen (W × H).
 * Solo cuenta lo marcado dentro de la parte visible: si la imagen está recortada, lo oculto no se toca.
 */
export function buildMask(
  img: ImageLike,
  strokes: readonly StrokeLike[],
  W: number,
  H: number,
): HTMLCanvasElement {
  const m = document.createElement('canvas');
  m.width = W;
  m.height = H;
  const g = m.getContext('2d');
  if (!g) throw new Error('El navegador no permite dibujar en canvas');
  g.beginPath();
  g.rect(img.cropX ?? 0, img.cropY ?? 0, img.width, img.height);
  g.clip();
  g.strokeStyle = '#ffffff';
  g.fillStyle = '#ffffff';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const p of strokes) {
    const M = strokeToBitmap(img, p);
    g.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
    g.lineWidth = p.strokeWidth;
    tracePath(g, p);
    g.stroke();
    // un punto suelto (clic sin arrastrar) también cuenta
    const first = p.path[0];
    if (p.path.length <= 2 && first) {
      g.beginPath();
      g.arc(
        Number(first[1]) - p.pathOffset.x,
        Number(first[2]) - p.pathOffset.y,
        p.strokeWidth / 2,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  return m;
}
