// Utilidades de color para los controles (los <input type="color"> solo aceptan #rrggbb).
import { Color } from 'fabric';

/** Convierte cualquier color CSS a #rrggbb. Si no se puede (o es transparente), devuelve fallback. */
export function toHex(c: unknown, fallback = '#000000'): string {
  if (!c || typeof c !== 'string') return fallback;
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
  try {
    const col = new Color(c);
    if (col.getAlpha() === 0) return fallback;
    return '#' + col.toHex().slice(0, 6).toLowerCase();
  } catch {
    return fallback;
  }
}

/** true si el relleno no se ve (vacío, 'transparent' o alfa 0). */
export function isNoFill(c: unknown): boolean {
  if (!c) return true;
  if (typeof c !== 'string') return false;
  if (c === 'transparent') return true;
  try {
    return new Color(c).getAlpha() === 0;
  } catch {
    return false;
  }
}

/** true si el color es claro o casi transparente (para elegir un fondo de miniatura que contraste). */
export function isLight(c: unknown): boolean {
  if (typeof c !== 'string' || !c) return false;
  try {
    const [r, g, b, a] = new Color(c).getSource();
    return a < 0.3 || 0.299 * r + 0.587 * g + 0.114 * b > 200;
  } catch {
    return false;
  }
}

/**
 * Paleta del diseño: los colores que ya se usan, sin repetir, de los más usados a los menos usados
 * (a igual cantidad, en el orden en que aparecen). Ignora vacíos, transparentes y valores que no son colores.
 */
export function documentPalette(values: readonly unknown[], max = 12): string[] {
  const count = new Map<string, number>();
  for (const v of values) {
    if (typeof v !== 'string' || isNoFill(v)) continue;
    let hex = '';
    try {
      if (!new Color(v).isUnrecognised) hex = toHex(v, '');
    } catch {
      hex = '';
    }
    if (hex) count.set(hex, (count.get(hex) ?? 0) + 1);
  }
  return [...count.entries()]
    .map(([hex, n], i) => ({ hex, n, i }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .slice(0, max)
    .map((x) => x.hex);
}
