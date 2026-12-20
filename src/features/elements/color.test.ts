import { describe, expect, it } from 'vitest';
import { isLight, isNoFill, toHex } from './color';

describe('colores', () => {
  it('convierte a #rrggbb', () => {
    expect(toHex('#FF4F7B')).toBe('#ff4f7b');
    expect(toHex('rgb(255, 0, 0)')).toBe('#ff0000');
    expect(toHex('#abc')).toBe('#aabbcc');
    expect(toHex('rgba(0,0,0,0)', '#123456')).toBe('#123456');
    expect(toHex(null, '#ffffff')).toBe('#ffffff');
    expect(toHex({ type: 'linear' }, '#ffffff')).toBe('#ffffff');
  });

  it('detecta rellenos invisibles', () => {
    expect(isNoFill('')).toBe(true);
    expect(isNoFill(null)).toBe(true);
    expect(isNoFill('transparent')).toBe(true);
    expect(isNoFill('rgba(0,0,0,0)')).toBe(true);
    expect(isNoFill('#ff0000')).toBe(false);
  });

  it('detecta colores claros', () => {
    expect(isLight('#ffffff')).toBe(true);
    expect(isLight('rgba(0,0,0,0.1)')).toBe(true);
    expect(isLight('#111111')).toBe(false);
    expect(isLight(undefined)).toBe(false);
  });
});
