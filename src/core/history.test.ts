import { describe, expect, it } from 'vitest';
import { History, fingerprint } from './history';

describe('History', () => {
  it('deshace y rehace en orden', () => {
    const h = new History({ n: 0 });
    h.push({ n: 1 });
    h.push({ n: 2 });
    expect(h.undo()).toEqual({ n: 1 });
    expect(h.undo()).toEqual({ n: 0 });
    expect(h.undo()).toBeNull();
    expect(h.redo()).toEqual({ n: 1 });
    expect(h.canRedo).toBe(true);
  });

  it('ignora estados iguales al actual', () => {
    const h = new History({ a: 'x' });
    expect(h.push({ a: 'x' })).toBe(false);
    expect(h.canUndo).toBe(false);
  });

  it('un cambio nuevo borra lo que se podía rehacer', () => {
    const h = new History(0);
    h.push(1);
    h.undo();
    h.push(2);
    expect(h.canRedo).toBe(false);
    expect(h.value).toBe(2);
  });

  it('respeta el límite de pasos', () => {
    const h = new History(0, 3);
    for (let i = 1; i <= 10; i++) h.push(i);
    let steps = 0;
    while (h.undo() !== null) steps++;
    expect(steps).toBe(3);
  });
});

describe('fingerprint', () => {
  it('acorta cadenas largas pero distingue finales distintos', () => {
    const a = 'data:' + 'x'.repeat(1000) + 'A';
    const b = 'data:' + 'x'.repeat(1000) + 'B';
    expect(fingerprint({ src: a }).length).toBeLessThan(200);
    expect(fingerprint({ src: a })).not.toBe(fingerprint({ src: b }));
  });
});
