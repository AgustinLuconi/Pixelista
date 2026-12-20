import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FONT_TIMEOUT_MS, baseFamily, ensureFont, fontSpec, resetFontCache } from './fonts';

/** FontFaceSet falso: `load` se resuelve (o no) y `check` dice si la fuente está. */
function fakeFonts({ loads, family }: { loads: boolean; family: string }): FontFaceSet {
  const faces = [{ family: `"${family}"`, status: loads ? 'loaded' : 'unloaded' }];
  const set = {
    load: vi.fn(() => (loads ? Promise.resolve([]) : new Promise(() => {}))),
    check: vi.fn(() => loads),
    [Symbol.iterator]: () => faces[Symbol.iterator](),
  };
  return set as unknown as FontFaceSet;
}

describe('fuentes', () => {
  beforeEach(() => resetFontCache());
  afterEach(() => vi.useRealTimers());

  it('toma la primera familia sin comillas', () => {
    expect(baseFamily('"Bebas Neue", sans-serif')).toBe('Bebas Neue');
    expect(baseFamily(undefined)).toBe('Inter');
    expect(baseFamily('')).toBe('Inter');
    expect(fontSpec('Anton', 'bold', 'italic')).toBe('italic bold 48px "Anton"');
  });

  it('devuelve true cuando la fuente carga y no la pide dos veces', async () => {
    const fonts = fakeFonts({ loads: true, family: 'Anton' });
    expect(await ensureFont('Anton', 'normal', 'normal', fonts)).toBe(true);
    expect(await ensureFont('"Anton", sans-serif', 'normal', 'normal', fonts)).toBe(true);
    expect(fonts.load).toHaveBeenCalledTimes(1);
  });

  it('si la fuente no llega, se rinde a los pocos segundos y devuelve false', async () => {
    vi.useFakeTimers();
    const fonts = fakeFonts({ loads: false, family: 'Lobster' });
    const p = ensureFont('Lobster', 'normal', 'normal', fonts);
    await vi.advanceTimersByTimeAsync(FONT_TIMEOUT_MS + 10);
    expect(await p).toBe(false);
  });

  it('sin API de fuentes devuelve false', async () => {
    expect(await ensureFont('Inter', 'normal', 'normal', undefined)).toBe(false);
  });
});
