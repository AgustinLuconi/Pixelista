// Fuentes del texto: lista, carga con tiempo límite y nueva medición cuando llegan.

/** Familias cargadas en index.html (Google Fonts). */
export const FONTS = [
  'Inter',
  'Outfit',
  'Montserrat',
  'Poppins',
  'Bebas Neue',
  'Anton',
  'Oswald',
  'Playfair Display',
  'Roboto Slab',
  'Lobster',
  'Pacifico',
  'Permanent Marker',
  'Caveat',
  'Bangers',
  'Righteous',
] as const;

/** Respaldo para las vistas previas del panel. */
export const FONT_FALLBACK = ', system-ui, sans-serif';

/** Tiempo máximo de espera de una fuente (sin red, la fuente no llega nunca). */
export const FONT_TIMEOUT_MS = 3500;

/** Primera familia de una lista CSS, sin comillas: '"Bebas Neue", sans-serif' → 'Bebas Neue'. */
export function baseFamily(f: unknown): string {
  const s = String(f || 'Inter')
    .split(',')[0]
    ?.replace(/["']/g, '')
    .trim();
  return s || 'Inter';
}

/** Spec de CSS Font Loading para una familia. */
export const fontSpec = (family: string, weight: string | number = 'normal', style = 'normal'): string =>
  `${style} ${weight} 48px "${baseFamily(family)}"`;

const SAMPLE = 'AaÁñ';
const fontState = new Map<string, Promise<boolean>>();

/** Para pruebas: olvida las fuentes ya pedidas. */
export function resetFontCache(): void {
  fontState.clear();
}

/** Espera a que la fuente esté disponible (máx. FONT_TIMEOUT_MS). Devuelve true si cargó. */
export function ensureFont(
  family: string,
  weight: string | number = 'normal',
  style = 'normal',
  fonts: FontFaceSet | undefined = typeof document !== 'undefined' ? document.fonts : undefined,
): Promise<boolean> {
  const fam = baseFamily(family);
  const key = `${fam}|${weight}|${style}`;
  let p = fontState.get(key);
  if (!p) {
    const spec = fontSpec(fam, weight, style);
    p = (async () => {
      if (!fonts?.load) return false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          fonts.load(spec, SAMPLE),
          new Promise((r) => (timer = setTimeout(r, FONT_TIMEOUT_MS))),
        ]);
      } catch {
        // sin red o fuente inexistente
      } finally {
        clearTimeout(timer);
      }
      try {
        return (
          fonts.check(spec, SAMPLE) &&
          [...fonts].some((f) => f.family.replace(/["']/g, '') === fam && f.status === 'loaded')
        );
      } catch {
        return false;
      }
    })();
    fontState.set(key, p);
  }
  return p;
}
