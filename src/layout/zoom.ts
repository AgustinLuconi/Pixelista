// Cálculos de zoom (puros, para poder probarlos sin navegador).

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 8;

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** Zoom nuevo para un giro de rueda. deltaMode 1 = líneas (Firefox), 0 = píxeles. */
export function wheelZoom(zoom: number, deltaY: number, deltaMode = 0): number {
  const px = deltaMode === 1 ? deltaY * 16 : deltaY;
  // Limita cada paso para que un mouse con rueda "rápida" no salte de golpe.
  const step = Math.max(-60, Math.min(60, px));
  return clampZoom(zoom * Math.exp(-step * 0.0035));
}

/** Zoom nuevo durante un pellizco: proporcional a cuánto se separaron los dedos. */
export function pinchZoom(startZoom: number, startDist: number, dist: number): number {
  if (startDist <= 0) return startZoom;
  return clampZoom(startZoom * (dist / startDist));
}
