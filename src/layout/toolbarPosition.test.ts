import { describe, expect, it } from 'vitest';
import { toolbarPosition } from './toolbarPosition';

const area = { w: 400, h: 600 };
const bar = { w: 300, h: 48 };

describe('barra de la selección', () => {
  it('va arriba y centrada sobre lo seleccionado', () => {
    const p = toolbarPosition({ left: 150, top: 300, width: 100, height: 50 }, area, bar);
    expect(p.placement).toBe('above');
    expect(p.left).toBe(50);
    // deja libre el control para girar, que está arriba de la selección
    expect(p.top).toBe(300 - 64 - 48);
  });

  it('cerca del borde de arriba va abajo', () => {
    const p = toolbarPosition({ left: 150, top: 60, width: 100, height: 50 }, area, bar);
    expect(p.placement).toBe('below');
    expect(p.top).toBe(60 + 50 + 12);
  });

  it('si lo seleccionado ocupa todo, queda adentro arriba', () => {
    const p = toolbarPosition({ left: 0, top: 0, width: 400, height: 600 }, area, bar);
    expect(p.placement).toBe('inside');
    expect(p.top).toBe(8);
  });

  it('no se sale por los costados', () => {
    expect(toolbarPosition({ left: -50, top: 300, width: 40, height: 40 }, area, bar).left).toBe(8);
    expect(toolbarPosition({ left: 390, top: 300, width: 40, height: 40 }, area, bar).left).toBe(92);
  });
});
