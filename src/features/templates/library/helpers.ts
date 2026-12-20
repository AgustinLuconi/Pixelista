// Piezas para armar plantillas: formas, degradados y texto editable.
import * as fabric from 'fabric';
import type { FabricObject, TOptions, TextboxProps, RectProps } from 'fabric';
import type { PxObject } from '@/core/types';
import { uid } from '@/core/util';

type TextOpts = Partial<TOptions<TextboxProps>>;
type ShapeOpts = Partial<TOptions<RectProps>>;

/** Texto editable. */
export const txt = (text: string, o: TextOpts = {}): fabric.Textbox =>
  new fabric.Textbox(text, {
    left: 0,
    top: 0,
    width: 600,
    fontFamily: 'Inter',
    fontSize: 48,
    fontWeight: 700,
    fill: '#111111',
    textAlign: 'left',
    lineHeight: 1.05,
    ...o,
  });

/** Texto centrado horizontalmente en un ancho W. */
export const ctxt = (text: string, W: number, top: number, width: number, o: TextOpts = {}) =>
  txt(text, { left: (W - width) / 2, top, width, textAlign: 'center', ...o });

export const rect = (
  left: number,
  top: number,
  width: number,
  height: number,
  fill: string | fabric.Gradient<'linear'>,
  o: ShapeOpts = {},
): fabric.Rect => new fabric.Rect({ left, top, width, height, fill, strokeWidth: 0, ...o });

export const circle = (cx: number, cy: number, r: number, fill: string, o: ShapeOpts = {}): fabric.Circle =>
  new fabric.Circle({ left: cx - r, top: cy - r, radius: r, fill, strokeWidth: 0, ...o });

export const poly = (points: [number, number][], fill: string, o: ShapeOpts = {}): fabric.Polygon =>
  new fabric.Polygon(
    points.map(([x, y]) => ({ x, y })),
    { fill, strokeWidth: 0, ...o },
  );

/** Degradado lineal en px relativos a la caja del objeto. */
export const lin = (x1: number, y1: number, x2: number, y2: number, colors: string[]) =>
  new fabric.Gradient<'linear'>({
    type: 'linear',
    gradientUnits: 'pixels',
    coords: { x1, y1, x2, y2 },
    colorStops: colors.map((color, i) => ({ offset: i / (colors.length - 1), color })),
  });

/** Suma propiedades propias de Pixelista (id, erRole, erData). */
function tag<T extends FabricObject>(o: T, props: Pick<PxObject, 'id' | 'erRole' | 'erData'>): T {
  return Object.assign(o, props);
}

/** Fondo bloqueado (para degradados: el color del lienzo solo admite colores lisos). */
export const bg = (W: number, H: number, fill: fabric.Gradient<'linear'>) =>
  tag(rect(0, 0, W, H, fill, { selectable: false, evented: false }), { erRole: 'background' });

/** Decoración que no roba clics (por ejemplo, sombras sobre una foto). */
export const deco = <T extends FabricObject>(o: T): T => {
  o.set({ selectable: false, evented: false });
  return o;
};

/** Hueco para foto. r: radio de las esquinas (para un círculo, la mitad del lado). */
export const slot = (
  left: number,
  top: number,
  width: number,
  height: number,
  { r = 0, fill = 'rgba(255,255,255,0.18)' }: { r?: number; fill?: string } = {},
) =>
  tag(rect(left, top, width, height, fill, { rx: r, ry: r }), {
    id: uid('slot'),
    erRole: 'image-slot',
    erData: { slot: true },
  });

/** Píldora con texto centrado. */
export function pill(
  left: number,
  top: number,
  width: number,
  height: number,
  fill: string,
  text: string,
  textOpts: TextOpts,
): FabricObject[] {
  const fs = textOpts.fontSize ?? 36;
  return [
    rect(left, top, width, height, fill, { rx: height / 2, ry: height / 2 }),
    txt(text, {
      left,
      top: top + (height - fs * 1.13) / 2,
      width,
      textAlign: 'center',
      lineHeight: 1,
      ...textOpts,
    }),
  ];
}

export const shadow = (color: string, blur: number, x = 0, y = 0) =>
  new fabric.Shadow({ color, blur, offsetX: x, offsetY: y });
