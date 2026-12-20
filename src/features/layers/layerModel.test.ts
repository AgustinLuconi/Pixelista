import { describe, expect, it } from 'vitest';
import { alignDelta, dropIndex, keepBackgroundsAtBottom, layerName, lockProps, moveItem } from './layerModel';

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

describe('nombres con rol propio', () => {
  it('marcos, collage, stickers y fondos de plantilla', () => {
    expect(layerName({ type: 'rect', erRole: 'image-slot', erData: { slot: true } })).toBe('Marco para foto');
    expect(layerName({ type: 'image', erRole: 'slot-photo' })).toBe('Foto en marco');
    expect(layerName({ type: 'rect', erRole: 'collage-cell', erData: { index: 2 } })).toBe(
      'Celda del collage 3',
    );
    expect(layerName({ type: 'image', erRole: 'collage-photo', erData: { index: 0 } })).toBe(
      'Foto del collage 1',
    );
    expect(layerName({ type: 'image', erRole: 'sticker' })).toBe('Sticker');
    expect(layerName({ type: 'group', erRole: 'sticker-badge', erData: { name: 'OK' } })).toBe(
      'Insignia: OK',
    );
    expect(layerName({ type: 'rect', erRole: 'background' })).toBe('Fondo');
    expect(layerName({ type: 'textbox', isText: true, erRole: 'sticker-caption', text: '¡Qué onda!' })).toBe(
      'Texto: ¡Qué onda!',
    );
  });
});

describe('arrastrar capas', () => {
  const centers = [10, 30, 50, 70];
  it('calcula dónde cae la fila según el puntero', () => {
    expect(dropIndex(centers, 0, 5)).toBe(0);
    expect(dropIndex(centers, 0, 35)).toBe(1);
    expect(dropIndex(centers, 0, 100)).toBe(3);
    expect(dropIndex(centers, 3, 0)).toBe(0);
    expect(dropIndex(centers, 3, 45)).toBe(2);
    expect(dropIndex(centers, 2, 50)).toBe(2);
  });

  it('mueve un elemento sin perder los demás', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveItem(['a', 'b'], 1, 9)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
  });
});
