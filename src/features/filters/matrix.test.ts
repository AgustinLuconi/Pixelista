import { describe, expect, it } from 'vitest';
import { applyToRGB, compose, ID, isIdentity, lerpM, mul, OPS } from './matrix';

const close = (a: number[], b: number[], d = 4) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i] ?? NaN, d));

describe('matrices de color', () => {
  it('la identidad no cambia nada al componer', () => {
    const m = OPS.saturation(0.5);
    close(mul(m, ID), m);
    close(mul(ID, m), m);
    expect(isIdentity(compose([]))).toBe(true);
  });

  it('compone en orden: primero a, después b', () => {
    const red: [number, number, number] = [0.8, 0.2, 0.1];
    const a = OPS.brightness(0.5);
    const b = OPS.invert();
    close(applyToRGB(mul(b, a), red), applyToRGB(b, applyToRGB(a, red)));
    close(compose([['brightness', 0.5], ['invert']]), mul(b, a));
  });

  it('lerpM mezcla con la identidad', () => {
    const s = OPS.sepia();
    close(lerpM(s, 0), [...ID]);
    close(lerpM(s, 1), s);
  });

  it('saturación -1 da gris y el negativo invierte', () => {
    const [r, g, b] = applyToRGB(OPS.saturation(-1), [1, 0, 0]);
    expect(r).toBeCloseTo(g);
    expect(g).toBeCloseTo(b);
    close(applyToRGB(OPS.invert(), [0.2, 0.5, 1]), [0.8, 0.5, 0]);
  });

  it('el tono en 0° no cambia nada y la temperatura positiva calienta', () => {
    expect(isIdentity(OPS.hue(0), 1e-9)).toBe(true);
    const [r, , b] = applyToRGB(OPS.temperature(1), [0.5, 0.5, 0.5]);
    expect(r).toBeGreaterThan(0.5);
    expect(b).toBeLessThan(0.5);
  });
});
