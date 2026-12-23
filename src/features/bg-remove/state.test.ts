import {
  DEFAULT_FILL,
  DEFAULT_REFINE,
  addBgStroke,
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
      strokes: [],
      fill: DEFAULT_FILL,
    });
  });

  it('completa lo que falte (diseños guardados con versiones viejas)', () => {
    const d = readBgData({ bgKey: 'k', originalSrc: 's', refine: { expand: 3 } })!;
    expect(d.refine).toEqual({ ...DEFAULT_REFINE, expand: 3 });
    expect(d.fill).toEqual(DEFAULT_FILL);
    expect(d.strokes).toEqual([]);
  });

  it('los trazos del pincel quedan en erData (sobreviven a recargar y al historial)', () => {
    const s1 = { mode: 'erase' as const, w: 0.05, p: [100, 200, 300, 400] };
    const s2 = { mode: 'restore' as const, w: 0.02, p: [5000, 5000] };
    const d0 = startCut({ filters: 1 }, 'k', 's');
    const d1 = addBgStroke(d0, s1);
    const d2 = addBgStroke(d1, s2);
    expect(readBgData(d2)!.strokes).toEqual([s1, s2]);
    expect(d2.filters).toBe(1);
    // nunca se modifica en el lugar: las instantáneas del historial siguen igual
    expect(readBgData(d1)!.strokes).toEqual([s1]);
    expect(readBgData(d0)!.strokes).toEqual([]);
    // ida y vuelta por JSON (como en el diseño guardado)
    expect(readBgData(JSON.parse(JSON.stringify(d2)) as Record<string, unknown>)!.strokes).toEqual([s1, s2]);
    expect(() => addBgStroke({}, s1)).toThrow();
  });

  it('descarta trazos inválidos y el contador viejo "edits"', () => {
    const good = { mode: 'erase', w: 0.1, p: [1, 2] };
    const d = readBgData({
      bgKey: 'k',
      originalSrc: 's',
      edits: 3,
      strokes: [
        good,
        { mode: 'x', w: 1, p: [1, 2] },
        { mode: 'erase', w: 0, p: [1, 2] },
        { mode: 'erase', w: 1, p: [1] },
        null,
      ],
    })!;
    expect(d.strokes).toEqual([good]);
    expect(addBgStroke({ bgKey: 'k', originalSrc: 's', edits: 2 }, good as never)).not.toHaveProperty(
      'edits',
    );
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
    expect(
      clearCut(addBgStroke(startCut(undefined, 'k', 's'), { mode: 'erase', w: 1, p: [0, 0] })),
    ).toBeUndefined();
    expect(clearCut({ bgKey: 'k', originalSrc: 's', edits: 1 })).toBeUndefined();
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
