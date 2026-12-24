import { describe, expect, it } from 'vitest';
import { PANEL_DEFAULT, PANEL_MAX, snapPanel, stepPanel } from './panelSize';

describe('alto del panel en el celular', () => {
  it('al soltar va al tamaño más cercano', () => {
    expect(snapPanel(410, 1000)).toBe(PANEL_DEFAULT);
    expect(snapPanel(600, 1000)).toBe(PANEL_MAX);
    expect(snapPanel(200, 1000)).toBe(0.25);
  });

  it('arrastrado hasta abajo se cierra', () => {
    expect(snapPanel(100, 1000)).toBeNull();
  });

  it('con el teclado pasa de uno a otro sin salirse', () => {
    expect(stepPanel(PANEL_DEFAULT, 1)).toBe(PANEL_MAX);
    expect(stepPanel(PANEL_MAX, 1)).toBe(PANEL_MAX);
    expect(stepPanel(0.25, -1)).toBe(0.25);
  });
});
