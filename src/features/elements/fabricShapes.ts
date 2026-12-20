// Objetos Fabric de la herramienta "Formas": figuras y degradado de fondo.
import * as fabric from 'fabric';
import type { FabricObject } from 'fabric';
import { editor } from '@/core/editor';
import { useUI } from '@/core/store';
import type { PxObject } from '@/core/types';
import { colorStops, gradientCoords, type GradientDef } from './gradients';
import type { ShapeDef } from './shapes';

const SHAPE_TYPES = ['rect', 'circle', 'triangle', 'polygon', 'polyline', 'path', 'line', 'ellipse'];

/** true si el objeto es una figura editable (no el degradado de fondo). */
export const isShape = (o: FabricObject | null | undefined): o is PxObject =>
  !!o && SHAPE_TYPES.includes(o.type) && (o as PxObject).erRole !== 'bg-gradient';

/** Figuras dentro de la selección (una sola o una selección múltiple). */
export function shapesIn(o: FabricObject | null): PxObject[] {
  if (o instanceof fabric.ActiveSelection) return o.getObjects().filter(isShape);
  return isShape(o) ? [o] : [];
}

/** Crea el objeto Fabric de una figura con el tamaño base indicado. */
export function makeShape(def: ShapeDef, size: number, color: string): FabricObject {
  const common = {
    fill: color,
    stroke: null,
    strokeWidth: 0,
    strokeUniform: true,
    strokeLineJoin: 'round' as const,
  };
  let obj: FabricObject;
  switch (def.id) {
    case 'rect':
      obj = new fabric.Rect({ ...common, width: size, height: size * 0.7 });
      break;
    case 'rounded':
      obj = new fabric.Rect({ ...common, width: size, height: size * 0.7, rx: size * 0.12, ry: size * 0.12 });
      break;
    case 'circle':
      obj = new fabric.Circle({ ...common, radius: size / 2 });
      break;
    case 'triangle':
      obj = new fabric.Triangle({ ...common, width: size, height: size * 0.9 });
      break;
    case 'line':
      obj = new fabric.Line([0, 0, size * 1.2, 0], {
        ...common,
        fill: null,
        stroke: color,
        strokeWidth: Math.max(2, Math.round(size * 0.04)),
        strokeLineCap: 'round',
      });
      break;
    default: {
      const k = size / 100;
      obj = def.points
        ? new fabric.Polygon(
            def.points.map(([x, y]) => ({ x, y })),
            common,
          )
        : new fabric.Path(def.d ?? '', common);
      obj.set({ scaleX: k, scaleY: k });
    }
  }
  (obj as PxObject).erData = { shape: def.id };
  return obj;
}

// ---------- fondo degradado ----------
export const findGradient = (): PxObject | undefined =>
  editor.canvas.getObjects().find((o) => (o as PxObject).erRole === 'bg-gradient') as PxObject | undefined;

/** Quita el degradado de fondo (sin guardar el paso: lo hace quien llama). */
export function removeGradient(): void {
  const g = findGradient();
  if (g) editor.batch(() => editor.canvas.remove(g));
}

/** Pone un rectángulo con degradado que cubre todo el diseño, bloqueado y al fondo. */
export function setGradient(def: GradientDef): void {
  const gradient = new fabric.Gradient({
    type: 'linear',
    gradientUnits: 'percentage',
    coords: gradientCoords(def.angle),
    colorStops: colorStops(def.stops),
  });
  const c = editor.canvas;
  editor.batch(() => {
    const old = findGradient();
    if (old) c.remove(old);
    const rect = new fabric.Rect({
      left: 0,
      top: 0,
      width: editor.width,
      height: editor.height,
      fill: gradient,
      strokeWidth: 0,
      selectable: false,
      evented: false,
      hasControls: false,
      lockMovementX: true,
      lockMovementY: true,
      lockScalingX: true,
      lockScalingY: true,
      lockRotation: true,
    }) as fabric.Rect & PxObject;
    rect.erRole = 'bg-gradient';
    rect.erData = { gradient: def.name };
    c.add(rect);
    c.sendObjectToBack(rect);
  });
  c.requestRenderAll();
  editor.commit();
}

/** Ajusta el degradado de fondo al tamaño del diseño. Devuelve true si cambió algo. */
export function fitGradientToDesign(): boolean {
  if (!editor.mounted) return false;
  const g = findGradient();
  if (!g) return false;
  const { width, height } = editor;
  if (
    g.left === 0 &&
    g.top === 0 &&
    g.width === width &&
    g.height === height &&
    g.scaleX === 1 &&
    g.scaleY === 1 &&
    !g.angle
  )
    return false;
  g.set({ left: 0, top: 0, width, height, scaleX: 1, scaleY: 1, angle: 0 });
  g.setCoords();
  editor.canvas.requestRenderAll();
  return true;
}

let following = false;
/**
 * Hace que el degradado de fondo siga cubriendo el diseño cuando cambia su tamaño.
 * El editor publica el tamaño nuevo en el store antes de guardar el paso, así que el ajuste entra en el mismo paso.
 */
export function followDesignSize(): void {
  if (following) return;
  following = true;
  useUI.subscribe((s, prev) => {
    if (s.width !== prev.width || s.height !== prev.height) fitGradientToDesign();
  });
}

/** Ángulo actual del degradado de fondo (el guardado o el de su definición). */
export function gradientAngle(g: PxObject, fallback = 180): number {
  const a = g.erData?.angle;
  return typeof a === 'number' ? a : fallback;
}

/** Cambia el ángulo del degradado de fondo. save: guarda el paso (al soltar el deslizador). */
export function setGradientAngle(angle: number, save = false): void {
  const g = findGradient();
  if (!g || !(g.fill instanceof fabric.Gradient)) return;
  const old = g.fill as fabric.Gradient<'linear'>;
  g.set(
    'fill',
    new fabric.Gradient({
      type: 'linear',
      gradientUnits: 'percentage',
      coords: gradientCoords(angle),
      colorStops: old.colorStops.map((s) => ({ ...s })),
    }),
  );
  g.erData = { ...(g.erData ?? {}), angle };
  g.dirty = true;
  editor.canvas.requestRenderAll();
  if (save) editor.commit();
}

/** Colores que ya usa el diseño (rellenos, bordes, degradados y fondo), para la paleta del documento. */
export function designColors(): unknown[] {
  if (!editor.mounted) return [];
  const out: unknown[] = [editor.background];
  const paint = (p: unknown) => {
    if (p instanceof fabric.Gradient) p.colorStops.forEach((s) => out.push(s.color));
    else out.push(p);
  };
  const walk = (list: FabricObject[]) =>
    list.forEach((o) => {
      if (o instanceof fabric.Group) return walk(o.getObjects());
      if (o.type === 'image') return;
      paint(o.fill);
      if (o.stroke && o.strokeWidth > 0) paint(o.stroke);
    });
  walk(editor.canvas.getObjects());
  return out;
}
