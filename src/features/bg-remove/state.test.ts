import {
  DEFAULT_FILL,
  DEFAULT_REFINE,
  clearCut,
  formatExpand,
  formatThreshold,
  isCut,
  patchBgData,
  readBgData,
  refineOptions,
  startCut,
} from './state';

describe('estado del recorte', () => {
  it('una imagen sin datos no está recortada', () => {
    expect(isCut(undefined)).toBe(false);
    expect(isCut({ bgKey: 'x' })).toBe(false);
    expect(readBgData({ foo: 1 })).toBeNull();
  });

  it('startCut conserva datos de otras herramientas y pone valores por defecto', () => {
    const d = startCut({ filters: { a: 1 } }, 'bg1', 'data:x');
    expect(d.filters).toEqual({ a: 1 });
    expect(isCut(d)).toBe(true);
    expect(readBgData(d)).toEqual({
      bgKey: 'bg1',
      originalSrc: 'data:x',
      refine: DEFAULT_REFINE,
      edits: 0,
      fill: DEFAULT_FILL,
    });
  });

  it('completa lo que falte (diseños guardados con versiones viejas)', () => {
    const d = readBgData({ bgKey: 'k', originalSrc: 's', refine: { expand: 3 } })!;
    expect(d.refine).toEqual({ ...DEFAULT_REFINE, expand: 3 });
    expect(d.fill).toEqual(DEFAULT_FILL);
    expect(d.edits).toBe(0);
  });

  it('patchBgData cambia un solo ajuste sin tocar el original', () => {
    const d0 = startCut(undefined, 'k', 's');
    const d1 = patchBgData(d0, 'fill', { mode: 'color' });
    expect(readBgData(d1)!.fill).toEqual({ ...DEFAULT_FILL, mode: 'color' });
    expect(readBgData(d0)!.fill.mode).toBe('none');
    expect(() => patchBgData({}, 'refine', { feather: 2 })).toThrow();
  });

  it('clearCut deja solo lo ajeno, o nada', () => {
    expect(clearCut(startCut(undefined, 'k', 's'))).toBeUndefined();
    expect(clearCut(startCut({ otro: true }, 'k', 's'))).toEqual({ otro: true });
    expect(clearCut(undefined)).toBeUndefined();
  });

  it('el umbral pasa de % a 0..1 y los textos de los deslizadores', () => {
    expect(refineOptions({ feather: 1, expand: -2, threshold: 50 })).toEqual({
      feather: 1,
      expand: -2,
      threshold: 0.5,
    });
    expect(formatExpand(3)).toBe('+3');
    expect(formatExpand(-3)).toBe('-3');
    expect(formatThreshold(0)).toBe('Auto');
    expect(formatThreshold(40)).toBe('40%');
  });
});
