import { describe, expect, it } from 'vitest';
import { alignDelta, keepBackgroundsAtBottom, layerName, lockProps } from './layerModel';

describe('nombres de capas', () => {
  it('fondos, textos, imágenes y formas', () => {
    expect(layerName({ type: 'rect', erRole: 'bg-gradient' })).toBe('Fondo degradado');
    expect(layerName({ type: 'image', erRole: 'background' })).toBe('Fondo (imagen)');
    expect(layerName({ type: 'textbox', isText: true, text: '  Hola   mundo lindo de verdad ' })).toBe(
      'Texto: Hola mundo lindo de',
    );
    expect(layerName({ type: 'textbox', isText: true, text: '' })).toBe('Texto: (vacío)');
    expect(layerName({ type: 'textbox', isText: true, text: 'Supercalifragilisticoespialidoso' })).toBe(
      'Texto: Supercalifragilisticoespiali…',
    );
    expect(layerName({ type: 'image' })).toBe('Imagen');
    expect(layerName({ type: 'group' })).toBe('Grupo');
    expect(layerName({ type: 'path', erData: { shape: 'heart' } })).toBe('Forma: Corazón');
    expect(layerName({ type: 'path' })).toBe('Dibujo');
    expect(layerName({ type: 'ellipse' })).toBe('Forma');
  });
});

describe('alinear', () => {
  const box = { left: 10, top: 20, width: 100, height: 50 };
  it('calcula el desplazamiento respecto del diseño', () => {
    expect(alignDelta('left', box, 1000, 500)).toEqual({ dx: -10, dy: 0 });
    expect(alignDelta('center', box, 1000, 500)).toEqual({ dx: 440, dy: 0 });
    expect(alignDelta('right', box, 1000, 500)).toEqual({ dx: 890, dy: 0 });
    expect(alignDelta('top', box, 1000, 500)).toEqual({ dx: 0, dy: -20 });
    expect(alignDelta('middle', box, 1000, 500)).toEqual({ dx: 0, dy: 205 });
    expect(alignDelta('bottom', box, 1000, 500)).toEqual({ dx: 0, dy: 430 });
  });
});

describe('bloqueo y orden', () => {
  it('bloquear apaga selección y movimientos', () => {
    expect(lockProps(true)).toMatchObject({
      selectable: false,
      evented: false,
      lockMovementX: true,
      lockRotation: true,
    });
    expect(lockProps(false)).toMatchObject({ selectable: true, hasControls: true, lockScalingY: false });
  });

  it('"Al fondo" deja los fondos bloqueados debajo', () => {
    const stack = ['moved', 'bg1', 'bg2', 'a', 'b'];
    const isBg = (s: string) => s.startsWith('bg');
    expect(keepBackgroundsAtBottom(stack, isBg, ['moved'])).toEqual(['bg1', 'bg2', 'moved', 'a', 'b']);
    // Si se mueve un fondo a propósito, no se lo corrige.
    expect(keepBackgroundsAtBottom(['bg1', 'a'], isBg, ['bg1'])).toEqual(['bg1', 'a']);
  });
});
