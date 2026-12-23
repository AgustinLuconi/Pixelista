import { describe, expect, it } from 'vitest';
import { documentPalette, isLight, isNoFill, toHex } from './color';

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

describe('paleta del diseño', () => {
  it('junta colores sin repetir, los más usados primero', () => {
    expect(
      documentPalette([
        '#FF0000',
        'rgb(0,0,255)',
        '#ff0000',
        null,
        '',
        'transparent',
        'rgba(0,0,0,0)',
        7,
        '#00f',
      ]),
    ).toEqual(['#ff0000', '#0000ff']);
  });

  it('a igual cantidad respeta el orden de aparición y corta en el máximo', () => {
    expect(documentPalette(['#111111', '#222222', '#333333'], 2)).toEqual(['#111111', '#222222']);
    expect(documentPalette(['no-es-color', '#abc'])).toEqual(['#aabbcc']);
  });
});
