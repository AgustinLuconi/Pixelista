// Contrato del "borrador mágico". Lo implementa la herramienta eraser (con un Web Worker).
import type { AIProgress } from './segment';

/** Rellena lo marcado en blanco en maskCanvas (mismo tamaño que la imagen). */
export async function inpaint(
  _image: HTMLCanvasElement,
  _mask: HTMLCanvasElement,
  _opts: AIProgress = {},
): Promise<HTMLCanvasElement> {
  throw new Error('El borrador todavía no está disponible');
}
