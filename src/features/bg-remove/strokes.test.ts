import { describe, expect, it } from 'vitest';
import {
  STROKE_SCALE,
  drawStrokes,
  encodeStroke,
  flattenPath,
  isStroke,
  simplify,
  type Mat2D,
  type StrokeCtx,
} from './strokes';

const ID: Mat2D = [1, 0, 0, 1, 0, 0];

describe('flattenPath', () => {
  it('aplica la matriz y el desplazamiento', () => {
    const pts = flattenPath(
      [
        ['M', 10, 20],
        ['L', 30, 20],
      ],
      [2, 0, 0, 2, 5, 5],
      { x: 10, y: 10 },
    );
    expect(pts).toEqual([5, 25, 45, 25]);
  });

  it('aproxima curvas cuadráticas y cúbicas por puntos sobre la curva', () => {
    const q = flattenPath(
      [
        ['M', 0, 0],
        ['Q', 50, 100, 100, 0],
      ],
      ID,
      undefined,
      2,
    );
    // t = 0,5 → (50, 50); t = 1 → (100, 0)
    expect(q).toEqual([0, 0, 50, 50, 100, 0]);
    const c = flattenPath(
      [
        ['M', 0, 0],
        ['C', 0, 100, 100, 100, 100, 0],
      ],
      ID,
      undefined,
      2,
    );
    expect(c).toEqual([0, 0, 50, 75, 100, 0]);
  });

  it('ignora comandos desconocidos y devuelve vacío si hay valores inválidos', () => {
    expect(flattenPath([['Z']], ID)).toEqual([]);
    expect(flattenPath([['M', 'a', 1]], ID)).toEqual([]);
  });
});

describe('simplify', () => {
  it('quita puntos alineados y conserva las esquinas', () => {
    const line = [0, 0, 1, 0.01, 2, 0, 3, 0, 4, 0, 4, 1, 4, 2];
    expect(simplify(line, 0.1)).toEqual([0, 0, 4, 0, 4, 2]);
  });
  it('con dos puntos o menos no cambia nada', () => {
    expect(simplify([1, 2, 3, 4], 10)).toEqual([1, 2, 3, 4]);
  });
});

describe('encodeStroke', () => {
  const cmds = [
    ['M', 100, 50],
    ['L', 200, 50],
    ['L', 300, 50],
    ['L', 300, 150],
  ] as const;

  it('guarda puntos relativos a la foto (diezmilésimos) y el ancho relativo al ancho', () => {
    const s = encodeStroke(cmds, ID, { x: 0, y: 0 }, 400, 200, 20, 'erase')!;
    expect(s.mode).toBe('erase');
    expect(s.w).toBe(0.05);
    expect(s.p).toEqual([2500, 2500, 7500, 2500, 7500, 7500]); // el punto del medio sobra
    expect(isStroke(s)).toBe(true);
  });

  it('un toque sin arrastrar queda como un solo punto', () => {
    const s = encodeStroke(
      [
        ['M', 100, 100],
        ['L', 100.02, 100],
      ],
      ID,
      { x: 0, y: 0 },
      1000,
      1000,
      10,
      'restore',
    )!;
    expect(s.p).toEqual([1000, 1000]);
  });

  it('nada para trazos vacíos o tamaños inválidos', () => {
    expect(encodeStroke([], ID, { x: 0, y: 0 }, 10, 10, 1, 'erase')).toBeNull();
    expect(encodeStroke(cmds, ID, { x: 0, y: 0 }, 0, 10, 1, 'erase')).toBeNull();
    expect(encodeStroke(cmds, ID, { x: 0, y: 0 }, 10, 10, 0, 'erase')).toBeNull();
  });
});

/** Contexto falso que anota lo que se dibuja. */
function fakeCtx() {
  const log: string[] = [];
  const g: StrokeCtx = {
    lineCap: 'butt',
    lineJoin: 'miter',
    lineWidth: 1,
    strokeStyle: '',
    fillStyle: '',
    beginPath: () => log.push('begin'),
    moveTo: (x, y) => log.push(`M${x},${y}`),
    lineTo: (x, y) => log.push(`L${x},${y}`),
    arc: (x, y, r) => log.push(`A${x},${y},${r}`),
    stroke: () => log.push(`stroke ${String(g.strokeStyle)} ${g.lineWidth}`),
    fill: () => log.push(`fill ${String(g.fillStyle)}`),
  };
  return { g, log };
}

describe('drawStrokes', () => {
  it('lleva los trazos al tamaño de la máscara, con su color según el modo', () => {
    const { g, log } = fakeCtx();
    drawStrokes(
      g,
      [
        { mode: 'erase', w: 0.1, p: [0, 0, STROKE_SCALE, STROKE_SCALE / 2] },
        { mode: 'restore', w: 0.05, p: [5000, 5000] },
      ],
      200,
      100,
    );
    expect(g.lineCap).toBe('round');
    expect(log).toEqual([
      'begin',
      'M0,0',
      'L200,50',
      'stroke #000000 20',
      'begin',
      'A100,50,5',
      'fill #ffffff',
    ]);
  });

  it('el mismo trazo guardado se dibuja igual en máscaras de otro tamaño (después de recargar)', () => {
    const s = encodeStroke(
      [
        ['M', 0, 0],
        ['L', 800, 600],
      ],
      ID,
      { x: 0, y: 0 },
      800,
      600,
      40,
      'erase',
    )!;
    const a = fakeCtx();
    drawStrokes(a.g, [s], 400, 300);
    expect(a.log).toEqual(['begin', 'M0,0', 'L400,300', 'stroke #000000 20']);
  });
});

describe('isStroke', () => {
  it('valida lo leído de un diseño guardado', () => {
    expect(isStroke({ mode: 'erase', w: 0.1, p: [1, 2] })).toBe(true);
    expect(isStroke({ mode: 'erase', w: 0.1, p: [1, 2, 3] })).toBe(false);
    expect(isStroke({ mode: 'erase', w: 0.1, p: [1, Number.NaN] })).toBe(false);
    expect(isStroke({ mode: 'restore', w: -1, p: [1, 2] })).toBe(false);
    expect(isStroke('x')).toBe(false);
  });
});
