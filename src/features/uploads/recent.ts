// Lista de imágenes subidas en la sesión. Lógica pura.

/** Cuántas se recuerdan (son dataURL en memoria: con fotos grandes ocupan mucho). */
export const MAX_RECENT = 24;

/** Agrega una imagen a la lista de recientes: la última primero, sin repetir y con un máximo. */
export function remember(list: readonly string[], url: string, max = MAX_RECENT): string[] {
  return [url, ...list.filter((u) => u !== url)].slice(0, max);
}
