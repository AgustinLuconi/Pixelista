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
