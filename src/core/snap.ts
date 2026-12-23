// Imán al centro y a los bordes del diseño mientras se mueve un objeto (lógica pura).

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Snap {
  dx: number;
  dy: number;
  /** Líneas guía a dibujar: x verticales, y horizontales (en coordenadas del diseño). */
  guidesX: number[];
  guidesY: number[];
}

function axis(start: number, size: number, total: number, tol: number): { d: number; guide: number | null } {
  const targets = [0, total / 2, total];
  const points = [start, start + size / 2, start + size];
  let best: { d: number; guide: number | null } = { d: 0, guide: null };
  let bestDist = tol;
  for (const t of targets)
    for (const p of points) {
      const dist = Math.abs(t - p);
      if (dist <= bestDist) {
        bestDist = dist;
        best = { d: t - p, guide: t };
      }
    }
  return best;
}

/** Cuánto correr el objeto para pegarlo al centro o a un borde cercano. tol: distancia máxima (diseño). */
export function snapBox(box: Box, design: { w: number; h: number }, tol: number): Snap {
  const x = axis(box.left, box.width, design.w, tol);
  const y = axis(box.top, box.height, design.h, tol);
  return {
    dx: x.d,
    dy: y.d,
    guidesX: x.guide === null ? [] : [x.guide],
    guidesY: y.guide === null ? [] : [y.guide],
  };
}
