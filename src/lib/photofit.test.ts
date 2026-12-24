import { describe, expect, it } from 'vitest';
import type { FabricObject } from 'fabric';
import { coverCrop, isLightColor, opensOnTap, panCrop } from './photofit';

describe('coverCrop', () => {
  it('una foto apaisada en un marco cuadrado se recorta a los costados, centrada', () => {
    const c = coverCrop({ w: 900, h: 600 }, { w: 300, h: 300 });
    expect(c.scale).toBeCloseTo(0.5);
    expect(c.width).toBeCloseTo(600);
    expect(c.height).toBeCloseTo(600);
    expect(c.cropX).toBeCloseTo(150);
    expect(c.cropY).toBeCloseTo(0);
    expect(c.width * c.scale).toBeCloseTo(300);
    expect(c.cx).toBeCloseTo(0.5);
  });

  it('con zoom 2 el recorte es la mitad y sigue cubriendo el marco', () => {
    const c = coverCrop({ w: 1000, h: 1000 }, { w: 200, h: 100 }, 2);
    expect(c.scale).toBeCloseTo(0.4);
    expect(c.width * c.scale).toBeCloseTo(200);
    expect(c.height * c.scale).toBeCloseTo(100);
    expect(c.width).toBeCloseTo(500);
  });

  it('limita el zoom entre 1 y 5', () => {
    expect(coverCrop({ w: 100, h: 100 }, { w: 50, h: 50 }, 0.2).zoom).toBe(1);
    expect(coverCrop({ w: 100, h: 100 }, { w: 50, h: 50 }, 9).zoom).toBe(5);
  });

  it('el centro pedido se corrige para no salirse del bitmap', () => {
    const c = coverCrop({ w: 900, h: 600 }, { w: 300, h: 300 }, 1, 0, 0.5);
    expect(c.cropX).toBe(0);
    expect(c.cx).toBeCloseTo(300 / 900);
    const d = coverCrop({ w: 900, h: 600 }, { w: 300, h: 300 }, 1, 1, 0.5);
    expect(d.cropX).toBeCloseTo(300);
  });
});

describe('panCrop', () => {
  const nat = { w: 900, h: 600 };
  const crop = { cropX: 150, cropY: 0, width: 600, height: 600 };
  it('arrastrar a la derecha muestra la parte izquierda de la foto', () => {
    const p = panCrop(nat, crop, 0.5, 50, 0);
    expect(p.cropX).toBeCloseTo(50);
    expect(p.cropY).toBe(0);
  });
  it('no deja que el recorte se salga', () => {
    expect(panCrop(nat, crop, 0.5, 1000, 1000).cropX).toBe(0);
    expect(panCrop(nat, crop, 0.5, -1000, -1000).cropX).toBe(300);
    expect(panCrop(nat, crop, 0.5, 0, -1000).cropY).toBe(0);
  });
});

describe('isLightColor', () => {
  it('distingue colores claros y oscuros', () => {
    expect(isLightColor('#e6e6ee')).toBe(true);
    expect(isLightColor('#111111')).toBe(false);
    expect(isLightColor('rgba(255,255,255,0.18)')).toBe(false);
    expect(isLightColor(null)).toBe(false);
  });
});

describe('opensOnTap', () => {
  const obj = (erRole?: string) => ({ erRole }) as unknown as FabricObject;
  it('las celdas del collage se llenan con un toque; los huecos de plantilla, no', () => {
    expect(opensOnTap(obj('collage-cell'))).toBe(true);
    expect(opensOnTap(obj('image-slot'))).toBe(false);
    expect(opensOnTap(obj())).toBe(false);
    expect(opensOnTap(null)).toBe(false);
  });

  it('en pantallas táctiles, los huecos de plantilla también se llenan con un toque', () => {
    expect(opensOnTap(obj('image-slot'), true)).toBe(true);
    expect(opensOnTap(obj(), true)).toBe(false);
  });
});
