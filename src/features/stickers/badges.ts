// Insignias vectoriales listas para sumar al diseño (funcionan sin foto).
import * as fabric from 'fabric';
import type { FabricObject } from 'fabric';
import type { PxObject } from '@/core/types';

function starPoints(n: number, R: number, r: number): { x: number; y: number }[] {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 ? r : R;
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    pts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
  }
  return pts;
}

const shadow = () => new fabric.Shadow({ color: 'rgba(0,0,0,0.28)', blur: 16, offsetX: 0, offsetY: 7 });
const C = { originX: 'center', originY: 'center', left: 0, top: 0 } as const;
const HEART =
  'M 150 75 C 120 20 30 30 35 105 C 40 165 110 200 150 250 C 190 200 260 165 265 105 C 270 30 180 20 150 75 Z';

function txt(
  str: string,
  { font = 'Bangers', size = 80, fill = '#fff', stroke = '#000', sw = 8, angle = 0, top = 0 } = {},
): FabricObject {
  return new fabric.FabricText(str, {
    ...C,
    top,
    angle,
    fontFamily: font,
    fontSize: size,
    fill,
    stroke,
    strokeWidth: sw,
    paintFirst: 'stroke',
    strokeLineJoin: 'round',
    textAlign: 'center',
  });
}

/** Forma principal con el borde blanco "de sticker" y sombra suave. */
function deco<T extends FabricObject>(o: T, extra: Record<string, unknown> = {}): T {
  o.set({ ...C, stroke: '#ffffff', strokeWidth: 14, strokeLineJoin: 'round', shadow: shadow(), ...extra });
  return o;
}

export interface Badge {
  name: string;
  make: () => FabricObject[];
}

export const BADGES: Badge[] = [
  {
    name: '¡Wow!',
    make: () => [
      deco(new fabric.Polygon(starPoints(14, 150, 112), { fill: '#ffd60a' })),
      new fabric.Polygon(starPoints(14, 150, 112), {
        ...C,
        fill: '',
        stroke: '#1d1d1d',
        strokeWidth: 4,
        strokeLineJoin: 'round',
        scaleX: 0.9,
        scaleY: 0.9,
      }),
      txt('¡WOW!', { size: 92, fill: '#ff2d55', stroke: '#1d1d1d', sw: 10, angle: -8 }),
    ],
  },
  {
    name: 'Jaja',
    make: () => [
      deco(new fabric.Rect({ width: 300, height: 130, rx: 65, ry: 65, fill: '#ff6fb5' })),
      txt('JAJA', { size: 92, fill: '#ffffff', stroke: '#c2185b', sw: 10, angle: -4 }),
    ],
  },
  {
    name: 'Te quiero',
    make: () => [
      deco(new fabric.Path(HEART, { fill: '#ff3b5c', scaleX: 1.15, scaleY: 1.15 })),
      txt('Te quiero', {
        font: 'Lobster',
        size: 50,
        fill: '#ffffff',
        stroke: '#9f0025',
        sw: 6,
        top: -6,
        angle: -6,
      }),
    ],
  },
  {
    name: 'Gracias',
    make: () => [
      deco(
        new fabric.Polygon(
          [
            { x: -175, y: -52 },
            { x: 175, y: -52 },
            { x: 140, y: 0 },
            { x: 175, y: 52 },
            { x: -175, y: 52 },
            { x: -140, y: 0 },
          ],
          { fill: '#14b8a6' },
        ),
      ),
      txt('¡GRACIAS!', { font: 'Anton', size: 56, fill: '#ffffff', stroke: '#0f5f58', sw: 6 }),
    ],
  },
  {
    name: 'Globo',
    make: () => [
      deco(
        new fabric.Path(
          'M -150 -10 C -150 -90 -70 -120 0 -120 C 70 -120 150 -90 150 -10 C 150 70 70 100 0 100 C -20 100 -40 98 -58 94 L -125 140 L -96 76 C -130 58 -150 28 -150 -10 Z',
          { fill: '#ffffff' },
        ),
        { stroke: '#1d1d1d', strokeWidth: 7 },
      ),
      txt('¡HOLA!', { size: 84, fill: '#1d1d1d', stroke: '#ffd60a', sw: 0, top: -10 }),
    ],
  },
  {
    name: 'Estrella',
    make: () => [
      deco(new fabric.Polygon(starPoints(5, 160, 78), { fill: '#ffb703' })),
      txt('TOP', { font: 'Anton', size: 58, fill: '#ffffff', stroke: '#b45309', sw: 6, top: 14 }),
    ],
  },
  {
    name: 'Corazón',
    make: () => [
      deco(new fabric.Circle({ radius: 140, fill: '#ffe4ec' })),
      new fabric.Circle({
        ...C,
        radius: 122,
        fill: '',
        stroke: '#ff4f7b',
        strokeWidth: 5,
        strokeDashArray: [14, 10],
      }),
      new fabric.Path(HEART, { ...C, top: -22, fill: '#ff4f7b', scaleX: 0.52, scaleY: 0.52 }),
      txt('AMOR', { font: 'Anton', size: 40, fill: '#ff4f7b', stroke: '#ffffff', sw: 0, top: 78 }),
    ],
  },
  {
    name: 'OK',
    make: () => [
      deco(new fabric.Circle({ radius: 125, fill: '#22c55e' })),
      txt('OK', { size: 140, fill: '#ffffff', stroke: '#15803d', sw: 12, angle: -6, top: 4 }),
    ],
  },
];

export function makeBadge(b: Badge): fabric.Group & PxObject {
  const g = new fabric.Group(b.make()) as fabric.Group & PxObject;
  g.erRole = 'sticker-badge';
  g.erData = { name: b.name };
  return g;
}

let fontsReady: Promise<unknown> | null = null;
/** Espera las fuentes de los stickers (como mucho 2,5 s, para no trabar sin conexión). */
export function loadStickerFonts(): Promise<unknown> {
  fontsReady ??= Promise.race([
    Promise.all(
      ['Bangers', 'Anton', 'Lobster'].map((f) => document.fonts.load(`40px "${f}"`).catch(() => null)),
    ),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  return fontsReady;
}

let thumbs: Promise<string[]> | null = null;
/** Miniaturas (dataURL) de las insignias, una vez cargadas las fuentes. */
export function badgeThumbs(): Promise<string[]> {
  thumbs ??= loadStickerFonts().then(() =>
    BADGES.map((b) => {
      try {
        const g = makeBadge(b);
        return g.toCanvasElement({ multiplier: 120 / Math.max(g.width, g.height) }).toDataURL('image/png');
      } catch (e) {
        console.error(e);
        return '';
      }
    }),
  );
  return thumbs;
}
