import { describe, expect, it } from 'vitest';
import { encodeUnderLimit, qualitySteps } from './webp';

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
