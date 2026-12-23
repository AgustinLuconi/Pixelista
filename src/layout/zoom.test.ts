import { MAX_ZOOM, MIN_ZOOM, pinchZoom, wheelZoom } from './zoom';

describe('zoom', () => {
  it('la rueda hacia arriba acerca y hacia abajo aleja', () => {
    expect(wheelZoom(1, -100)).toBeGreaterThan(1);
    expect(wheelZoom(1, 100)).toBeLessThan(1);
  });

  it('un paso de rueda está limitado', () => {
    expect(wheelZoom(1, -10000)).toBeCloseTo(wheelZoom(1, -60));
    expect(wheelZoom(1, 3, 1)).toBeCloseTo(wheelZoom(1, 48));
  });

  it('el pellizco sigue la distancia entre los dedos', () => {
    expect(pinchZoom(0.5, 100, 200)).toBeCloseTo(1);
    expect(pinchZoom(1, 200, 100)).toBeCloseTo(0.5);
    expect(pinchZoom(1, 0, 100)).toBe(1);
  });

  it('respeta los límites', () => {
    expect(pinchZoom(MAX_ZOOM, 10, 1000)).toBe(MAX_ZOOM);
    expect(pinchZoom(MIN_ZOOM, 1000, 10)).toBe(MIN_ZOOM);
  });
});
