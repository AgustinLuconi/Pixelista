import { describe, expect, it } from 'vitest';
import { encodeFirstUnder, encodeUnderLimit, formatKB, qualitySteps, whatsAppSummary } from './webp';

describe('qualitySteps', () => {
  it('baja de a 0.1 desde 0.95 hasta 0.05', () => {
    expect(qualitySteps()).toEqual([0.95, 0.85, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25, 0.15, 0.05]);
  });
});

describe('encodeUnderLimit', () => {
  it('se queda con la primera calidad que entra en el límite', async () => {
    const tried: number[] = [];
    const r = await encodeUnderLimit(async (q) => {
      tried.push(q);
      return { size: Math.round(q * 200_000) };
    }, 100 * 1024);
    expect(r.ok).toBe(true);
    expect(r.quality).toBe(0.45);
    expect(r.blob.size).toBeLessThan(100 * 1024);
    expect(tried).toEqual([0.95, 0.85, 0.75, 0.65, 0.55, 0.45]);
  });

  it('si ya entra a máxima calidad no prueba más', async () => {
    let n = 0;
    const r = await encodeUnderLimit(async () => (n++, { size: 10 }));
    expect([r.quality, r.ok, n]).toEqual([0.95, true, 1]);
  });

  it('si nada alcanza devuelve la menor calidad y ok = false', async () => {
    const r = await encodeUnderLimit(async () => ({ size: 1e9 }));
    expect(r.quality).toBe(0.05);
    expect(r.ok).toBe(false);
  });
});

describe('encodeFirstUnder', () => {
  it('si la original entra, no prueba las versiones suaves', async () => {
    let soft = 0;
    const r = await encodeFirstUnder([
      async (q) => ({ size: Math.round(q * 150_000) }),
      async () => (soft++, { size: 1 }),
    ]);
    expect([r.variant, r.ok, soft]).toEqual([0, true, 0]);
    expect(r.blob.size).toBeLessThan(100 * 1024);
  });

  it('una foto con mucho detalle pasa a la versión más suave que entre', async () => {
    const r = await encodeFirstUnder([
      async () => ({ size: 300_000 }),
      async (q) => ({ size: 90_000 + Math.round(q * 50_000) }),
      async () => ({ size: 10 }),
    ]);
    expect(r.variant).toBe(1);
    expect(r.ok).toBe(true);
    expect(r.blob.size).toBeLessThan(100 * 1024);
  });

  it('si nada entra, devuelve la más liviana', async () => {
    const r = await encodeFirstUnder([async () => ({ size: 500_000 }), async () => ({ size: 200_000 })]);
    expect([r.variant, r.ok, r.blob.size]).toEqual([1, false, 200_000]);
  });
});

describe('formatKB', () => {
  it('usa coma decimal', () => {
    expect(formatKB(43315)).toBe('42,3 KB');
    expect(formatKB(0)).toBe('0,0 KB');
  });
});

describe('whatsAppSummary', () => {
  it('cuenta el peso final y si hubo que suavizar', () => {
    expect(whatsAppSummary({ size: 43315, quality: 0.85, variant: 0, ok: true })).toBe(
      'WebP 512 × 512 de 42,3 KB (calidad 85 %).',
    );
    expect(whatsAppSummary({ size: 99000, quality: 0.05, variant: 1, ok: true })).toMatch(/Se suavizó/);
    expect(whatsAppSummary({ size: 150 * 1024, quality: 0.05, variant: 2, ok: false })).toBe(
      'Pesa 150,0 KB: WhatsApp pide menos de 100 KB. Probá con menos detalle o sin sombra.',
    );
  });
});
