// Bucle de calidad para el sticker de WhatsApp: baja la calidad de a pasos hasta quedar debajo del límite.

export const WHATSAPP_LIMIT = 100 * 1024;

/** Calidades a probar: 0.95, 0.85, … 0.05. */
export function qualitySteps(start = 0.95, step = 0.1, min = 0.05): number[] {
  const out: number[] = [];
  for (let q = start; q >= min - 1e-9; q = Math.round((q - step) * 100) / 100) out.push(q);
  return out;
}

/**
 * Codifica con calidades decrecientes y se queda con la primera que pesa menos que el límite.
 * Si ninguna alcanza, devuelve la de menor calidad (ok = false).
 */
export async function encodeUnderLimit<B extends { size: number }>(
  encode: (quality: number) => Promise<B>,
  limit = WHATSAPP_LIMIT,
  steps = qualitySteps(),
): Promise<{ blob: B; quality: number; ok: boolean }> {
  let last: { blob: B; quality: number } | null = null;
  for (const q of steps) {
    const blob = await encode(q);
    last = { blob, quality: q };
    if (blob.size < limit) return { ...last, ok: true };
  }
  if (!last) throw new Error('Sin calidades para probar');
  return { ...last, ok: false };
}

export interface EncodeResult<B> {
  blob: B;
  quality: number;
  /** Variante usada (0 = la original; las siguientes, versiones más suaves). */
  variant: number;
  ok: boolean;
}

/**
 * Prueba variantes de la imagen, de mejor a peor (por ejemplo, la original y versiones un poco más suaves
 * para fotos con mucho detalle), y se queda con la primera que entra en el límite. Si ninguna entra,
 * devuelve la más liviana (ok = false).
 */
export async function encodeFirstUnder<B extends { size: number }>(
  variants: readonly ((quality: number) => Promise<B>)[],
  limit = WHATSAPP_LIMIT,
  steps = qualitySteps(),
): Promise<EncodeResult<B>> {
  let best: EncodeResult<B> | null = null;
  for (let variant = 0; variant < variants.length; variant++) {
    const encode = variants[variant];
    if (!encode) continue;
    const r = await encodeUnderLimit(encode, limit, steps);
    if (r.ok) return { ...r, variant };
    if (!best || r.blob.size < best.blob.size) best = { ...r, variant };
  }
  if (!best) throw new Error('Sin variantes para probar');
  return best;
}

/** Peso legible en KB con coma decimal: 43315 → "42,3 KB". */
export function formatKB(bytes: number): string {
  return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
}

/** Texto con el resultado de la descarga para WhatsApp (también queda escrito en el panel). */
export function whatsAppSummary(r: { size: number; quality: number; variant: number; ok: boolean }): string {
  const kb = formatKB(r.size);
  if (!r.ok) return `Pesa ${kb}: WhatsApp pide menos de 100 KB. Probá con menos detalle o sin sombra.`;
  const soft = r.variant > 0 ? ' Se suavizó un poco para que entre en el límite.' : '';
  return `WebP 512 × 512 de ${kb} (calidad ${Math.round(r.quality * 100)} %).${soft}`;
}
