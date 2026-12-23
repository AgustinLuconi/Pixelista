import { describe, expect, it } from 'vitest';
import { EXPORT_PRESETS, matchPreset } from './exportPresets';

describe('usos de Exportar', () => {
  it('cada uso se reconoce a sí mismo', () => {
    for (const p of EXPORT_PRESETS) expect(matchPreset(p)).toBe(p.id);
  });

  it('si se cambia algo a mano, no queda ninguno marcado', () => {
    expect(matchPreset({ format: 'webp', mult: 1, quality: 92, transparent: false })).toBeNull();
    expect(matchPreset({ format: 'jpeg', mult: 1, quality: 70, transparent: false })).toBeNull();
    expect(matchPreset({ format: 'png', mult: 1, quality: 92, transparent: false })).toBeNull();
  });
});
