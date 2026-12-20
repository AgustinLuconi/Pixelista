// Contrato de la IA de "quitar fondo". Lo implementa la herramienta bg-remove (con un Web Worker).
export interface AIProgress {
  onProgress?: (fraction: number, label?: string) => void;
}

/** Máscara en escala de grises del mismo tamaño que la fuente (blanco = sujeto). */
export async function getMask(
  _source: HTMLCanvasElement | HTMLImageElement,
  _opts: AIProgress = {},
): Promise<HTMLCanvasElement> {
  throw new Error('Quitar fondo todavía no está disponible');
}

/** Copia de la fuente con el fondo transparente. */
export async function removeBackground(
  _source: HTMLCanvasElement | HTMLImageElement,
  _opts: AIProgress = {},
): Promise<HTMLCanvasElement> {
  throw new Error('Quitar fondo todavía no está disponible');
}
