import { describe, expect, it } from 'vitest';
import { buildFilterSpecs, cropRect, formatZoom, ratioValue, rotateAngle } from './chain';
import { PRESETS, presetById, presetMatrix } from './presets';
import { ADJ_DEFAULT, CROP_DEFAULT, readState, type FilterState } from './state';

const state = (p: Partial<FilterState> = {}): FilterState => ({ ...readState(null), ...p });

describe('filtros predefinidos', () => {
  it('son 22, con ids únicos y Original primero', () => {
    expect(PRESETS).toHaveLength(22);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(22);
    expect(PRESETS[0]?.id).toBe('original');
  });
  it('un id desconocido vuelve a Original', () => {
    expect(presetById('nada').id).toBe('original');
    expect(presetMatrix('negativo').slice(0, 5)).toEqual([-1, 0, 0, 0, 1]);
  });
  it('todos (menos Original) generan una cadena', () => {
    for (const p of PRESETS.slice(1))
      expect(buildFilterSpecs(state({ preset: p.id })).length).toBeGreaterThan(0);
  });
});

describe('buildFilterSpecs', () => {
  it('estado neutro: sin filtros', () => {
    expect(buildFilterSpecs(state())).toEqual([]);
    expect(buildFilterSpecs(state({ preset: 'byn', amount: 0 }))).toEqual([]);
  });

  it('arma la cadena en orden y escala grano/viñeta con la intensidad', () => {
    const st = state({
      preset: 'noir',
      amount: 50,
      adjust: {
        ...ADJ_DEFAULT,
        brightness: 20,
        vibrance: 30,
        sharpen: 50,
        blur: 50,
        grain: 10,
        vignette: 10,
      },
    });
    const specs = buildFilterSpecs(st);
    expect(specs.map((s) => s.type)).toEqual([
      'ColorMatrix',
      'Vibrance',
      'Convolute',
      'Blur',
      'Noise',
      'Vignette',
    ]);
    expect(specs[1]).toEqual({ type: 'Vibrance', vibrance: 0.3 });
    expect(specs[2]).toEqual({ type: 'Convolute', matrix: [0, -0.5, 0, -0.5, 3, -0.5, 0, -0.5, 0] });
    expect(specs[3]).toEqual({ type: 'Blur', blur: 0.3 });
    // grano: 10 + 10·0,5 = 15 → 24; viñeta: 10 + 50·0,5 = 35 %
    expect(specs[4]).toEqual({ type: 'Noise', noise: 24 });
    expect(specs[5]).toEqual({ type: 'Vignette', strength: 0.35 });
  });

  it('presetOnly ignora los ajustes (vistas previas)', () => {
    const st = state({ preset: 'drama', adjust: { ...ADJ_DEFAULT, blur: 80, brightness: 50 } });
    expect(buildFilterSpecs(st, { presetOnly: true }).map((s) => s.type)).toEqual([
      'ColorMatrix',
      'Vignette',
    ]);
  });

  it('la intensidad mezcla la matriz del filtro con la identidad', () => {
    const half = buildFilterSpecs(state({ preset: 'negativo', amount: 50 }))[0];
    expect(half?.type === 'ColorMatrix' && half.matrix.slice(0, 5)).toEqual([0, 0, 0, 0, 0.5]);
  });

  it('limita la viñeta a 100 %', () => {
    const st = state({ preset: 'lomo', adjust: { ...ADJ_DEFAULT, vignette: 90 } });
    expect(buildFilterSpecs(st).at(-1)).toEqual({ type: 'Vignette', strength: 1 });
  });
});

describe('recorte', () => {
  it('sin recorte devuelve la imagen entera', () => {
    expect(cropRect(900, 600, CROP_DEFAULT)).toEqual({ x: 0, y: 0, w: 900, h: 600 });
  });
  it('proporciones', () => {
    expect(ratioValue('16:9', 1, 1)).toBeCloseTo(16 / 9);
    expect(cropRect(900, 600, { ...CROP_DEFAULT, ratio: '1:1' })).toEqual({ x: 150, y: 0, w: 600, h: 600 });
    expect(cropRect(900, 600, { ...CROP_DEFAULT, ratio: '9:16' })).toEqual({ x: 281, y: 0, w: 338, h: 600 });
    expect(cropRect(600, 900, { ...CROP_DEFAULT, ratio: '16:9', y: 0 })).toEqual({
      x: 0,
      y: 0,
      w: 600,
      h: 338,
    });
  });
  it('acercar y posición', () => {
    expect(cropRect(1000, 500, { ratio: 'free', zoom: 50, x: 100, y: 0 })).toEqual({
      x: 500,
      y: 0,
      w: 500,
      h: 250,
    });
    // el acercamiento tiene un mínimo de 20 %
    expect(cropRect(1000, 500, { ratio: 'free', zoom: 1, x: 0, y: 100 })).toEqual({
      x: 0,
      y: 400,
      w: 200,
      h: 100,
    });
  });
  it('textos y giro', () => {
    expect(formatZoom(0)).toBe('1,0×');
    expect(formatZoom(80)).toBe('5,0×');
    expect(rotateAngle(0, -90)).toBe(270);
    expect(rotateAngle(275, 90)).toBe(0);
  });
});

describe('estado en erData', () => {
  it('completa con valores por defecto y descarta basura', async () => {
    const { writeState, isNeutralAdjust } = await import('./state');
    const st = readState({
      adjust: { brightness: 30, hue: 'x' },
      preset: 'nada',
      cropBox: { ratio: '7:2', zoom: 60 },
    });
    expect(st.adjust.brightness).toBe(30);
    expect(st.adjust.hue).toBe(0);
    expect(st.preset).toBe('original');
    expect(st.amount).toBe(100);
    expect(st.cropBox).toEqual({ ratio: 'free', zoom: 60, x: 50, y: 50 });
    expect(isNeutralAdjust(st.adjust)).toBe(false);
    const prev = { role: 'foto', adjust: { brightness: 1 } };
    const out = writeState(prev, st);
    expect(out).not.toBe(prev);
    expect(prev.adjust).toEqual({ brightness: 1 });
    expect(out.role).toBe('foto');
    expect(out.adjust).not.toBe(st.adjust);
  });
});
