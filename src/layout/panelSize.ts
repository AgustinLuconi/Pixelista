// Alto del panel en el celular (lógica pura). Los tamaños son fracciones del alto de la pantalla.

export const PANEL_DEFAULT = 0.4;
export const PANEL_MAX = 0.62;
export const PANEL_SIZES: readonly number[] = [0.25, PANEL_DEFAULT, PANEL_MAX];

/** Al soltar la manija: el tamaño más cercano, o null (cerrar) si se llevó hasta abajo. */
export function snapPanel(px: number, screen: number): number | null {
  const f = px / screen;
  if (f < 0.14) return null;
  return PANEL_SIZES.reduce((best, s) => (Math.abs(s - f) < Math.abs(best - f) ? s : best));
}

/** Tamaño siguiente (dir 1) o anterior (dir -1), para usar la manija con el teclado. */
export function stepPanel(size: number, dir: 1 | -1): number {
  const i = PANEL_SIZES.indexOf(size);
  return PANEL_SIZES[Math.min(PANEL_SIZES.length - 1, Math.max(0, i + dir))] ?? PANEL_DEFAULT;
}
