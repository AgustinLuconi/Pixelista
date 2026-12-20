// Lógica de "Quitar fondo" sobre el lienzo: recortar, recomponer con los ajustes, fondo nuevo,
// trazos de pincel y restaurar el original. El panel (Panel.tsx) solo llama a estas funciones.
import * as fabric from 'fabric';
import type { FabricImage, FabricObject, Path, TMat2D } from 'fabric';
import { editor } from '@/core/editor';
import type { PxObject } from '@/core/types';
import { createCanvas, ctx2d, loadImage, uid } from '@/core/util';
import { fitSize } from '@/lib/ai/mask';
import { applyMask, blurImage, refineMask } from '@/lib/ai/segment';
import { services } from '@/services';
import {
  FILL_ROLE,
  WORK_SIDE,
  clearCut,
  patchBgData,
  readBgData,
  refineOptions,
  startCut,
  type BgData,
  type Fill,
  type Refine,
} from './state';

export type Img = FabricImage & PxObject;
type Progress = (fraction: number, label?: string) => void;

export interface Stroke {
  path: Path2D;
  /** Escena → píxeles de la máscara de trabajo. */
  m: TMat2D;
  width: number;
  mode: BrushMode;
}
export type BrushMode = 'restore' | 'erase';

interface CacheEntry {
  /** Foto original a tamaño real. */
  src: HTMLCanvasElement;
  /** Máscara cruda del modelo, a tamaño de trabajo. */
  mask: HTMLCanvasElement;
  strokes: Stroke[];
}

/** Caché por recorte (clave = erData.bgKey). Sobrevive al cambiar de herramienta, no a recargar. */
const cache = new Map<string, CacheEntry>();

function scaledCopy(src: HTMLCanvasElement | HTMLImageElement, w: number, h: number): HTMLCanvasElement {
  const c = createCanvas(w, h);
  const g = ctx2d(c, true);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

const workMask = (mask: HTMLCanvasElement) =>
  scaledCopy(mask, ...fitSize(mask.width, mask.height, WORK_SIDE));

export const bgData = (img: Img | null | undefined): BgData | null => (img ? readBgData(img.erData) : null);

export const findByKey = (key: string): Img | null =>
  (editor.canvas
    .getObjects()
    .find((o) => o instanceof fabric.FabricImage && bgData(o as Img)?.bgKey === key) as Img | undefined) ??
  null;

const findFill = (key: string): PxObject | null =>
  (editor.canvas
    .getObjects()
    .find((o) => (o as PxObject).erRole === FILL_ROLE && (o as PxObject).erData?.forKey === key) as
    PxObject | undefined) ?? null;

/** Indica si recomponer va a necesitar volver a correr el modelo (por ejemplo, después de recargar). */
export const needsModel = (img: Img): boolean => !cache.has(bgData(img)?.bgKey ?? '');

/** Bitmap visible de la imagen sin filtros (si está recortada con cropX/cropY, solo esa parte). */
function sourceCanvas(img: Img): { canvas: HTMLCanvasElement; cropped: boolean } {
  const full = editor.getImageCanvas(img);
  const w = Math.round(img.width);
  const h = Math.round(img.height);
  const cx = Math.round(img.cropX || 0);
  const cy = Math.round(img.cropY || 0);
  if (!cx && !cy && w === full.width && h === full.height) return { canvas: full, cropped: false };
  const c = createCanvas(w, h);
  ctx2d(c).drawImage(full, cx, cy, w, h, 0, 0, w, h);
  return { canvas: c, cropped: true };
}

/** Asegura que haya fuente y máscara en caché (tras recargar la página hay que recalcular). */
async function ensureCache(data: BgData, onProgress?: Progress): Promise<CacheEntry> {
  const hit = cache.get(data.bgKey);
  if (hit) return hit;
  const el = await loadImage(data.originalSrc);
  const src = scaledCopy(el, el.naturalWidth, el.naturalHeight);
  const mask = await services.ai.getMask(src, { onProgress });
  const entry: CacheEntry = { src, mask: workMask(mask), strokes: [] };
  cache.set(data.bgKey, entry);
  return entry;
}

/** Máscara final = máscara refinada + trazos de pincel vigentes en el historial. */
function finalMask(c: CacheEntry, data: BgData): HTMLCanvasElement {
  const m = refineMask(c.mask, refineOptions(data.refine));
  const n = Math.min(c.strokes.length, data.edits);
  if (n) {
    const g = ctx2d(m);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const s of c.strokes.slice(0, n)) {
      g.setTransform(...s.m);
      g.strokeStyle = s.mode === 'restore' ? '#ffffff' : '#000000';
      g.lineWidth = s.width;
      g.stroke(s.path);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  return m;
}

/** Crea, actualiza o quita el objeto de fondo que va detrás del sujeto. */
async function syncFill(img: Img, c: CacheEntry, fill: Fill, key: string): Promise<void> {
  const old = findFill(key);
  if (old) editor.canvas.remove(old);
  if (fill.mode === 'none') return;
  const geo = {
    left: img.left,
    top: img.top,
    angle: img.angle,
    originX: img.originX,
    originY: img.originY,
    flipX: img.flipX,
    flipY: img.flipY,
    skewX: img.skewX,
    skewY: img.skewY,
  };
  let obj: FabricObject;
  if (fill.mode === 'color') {
    obj = new fabric.Rect({
      ...geo,
      width: img.width,
      height: img.height,
      scaleX: img.scaleX,
      scaleY: img.scaleY,
      fill: fill.color,
      strokeWidth: 0,
    });
  } else {
    const small = blurImage(c.src, fill.blur);
    obj = await fabric.FabricImage.fromURL(small.toDataURL('image/jpeg', 0.9));
    obj.set({ ...geo, scaleX: img.getScaledWidth() / obj.width, scaleY: img.getScaledHeight() / obj.height });
  }
  const px = obj as PxObject;
  px.erRole = FILL_ROLE;
  px.erData = { forKey: key };
  const idx = editor.canvas.getObjects().indexOf(img);
  editor.canvas.insertAt(Math.max(0, idx), obj);
  obj.setCoords();
  editor.canvas.requestRenderAll();
}

/** Vuelve a recortar la imagen con los ajustes de erData (sin volver a correr el modelo si está en caché). */
export async function recompose(img: Img): Promise<void> {
  const data = bgData(img);
  if (!data) return;
  const b = needsModel(img) ? editor.busy('Preparando…') : null;
  try {
    const c = await ensureCache(data, (f, t) => b?.update(f, t));
    const out = applyMask(c.src, finalMask(c, data));
    await editor.batchAsync(async () => {
      await editor.replaceImageElement(img, out);
      await syncFill(img, c, data.fill, data.bgKey);
    });
    editor.commit();
    editor.bumpSelection();
  } finally {
    b?.done();
  }
}

// ---------- acciones ----------

/** Quita el fondo de la imagen. Devuelve el tiempo que tardó (ms). */
export async function cut(img: Img): Promise<number> {
  const first = !services.ai.isSegmentationReady();
  const b = editor.busy(first ? 'Descargando el modelo de IA (solo la primera vez)…' : 'Quitando el fondo…');
  const t0 = performance.now();
  try {
    const { canvas: src, cropped } = sourceCanvas(img);
    const originalSrc = cropped ? src.toDataURL('image/png') : img.getSrc();
    const mask = await services.ai.getMask(src, { onProgress: (f, t) => b.update(f, t) });
    const key = uid('bg');
    cache.set(key, { src, mask: workMask(mask), strokes: [] });
    img.erData = startCut(img.erData, key, originalSrc);
    b.update(1, 'Recortando…');
    await recompose(img);
    editor.canvas.setActiveObject(img);
    editor.canvas.requestRenderAll();
    editor.bumpSelection();
    const ms = Math.round(performance.now() - t0);
    console.info(`[bg-remove] listo en ${ms} ms`);
    return ms;
  } finally {
    b.done();
  }
}

/** Vuelve a la foto original y borra el fondo agregado. */
export async function restoreOriginal(img: Img): Promise<void> {
  const data = bgData(img);
  if (!data) return;
  await editor.batchAsync(async () => {
    const f = findFill(data.bgKey);
    if (f) editor.canvas.remove(f);
    img.erData = clearCut(img.erData);
    await editor.replaceImageElement(img, data.originalSrc);
  });
  editor.commit();
  editor.bumpSelection();
}

/** Guarda un ajuste del borde en erData (después hay que llamar a recompose). */
export function patchRefine(img: Img, patch: Partial<Refine>): void {
  img.erData = patchBgData(img.erData, 'refine', patch);
  editor.bumpSelection();
}

/** Guarda un ajuste del fondo nuevo en erData (después hay que llamar a refreshFill). */
export function patchFill(img: Img, patch: Partial<Fill>): void {
  img.erData = patchBgData(img.erData, 'fill', patch);
  editor.bumpSelection();
}

/** Rehace el fondo nuevo según erData (no hace falta recomponer el sujeto). */
export async function refreshFill(img: Img): Promise<void> {
  const data = bgData(img);
  if (!data) return;
  const b = needsModel(img) ? editor.busy('Preparando…') : null;
  try {
    const c = await ensureCache(data, (f, t) => b?.update(f, t));
    await editor.batchAsync(() => syncFill(img, c, data.fill, data.bgKey));
    editor.commit();
    editor.bumpSelection();
  } finally {
    b?.done();
  }
}

/** Vista previa del color de fondo mientras se elige (sin guardar en el historial). */
export function previewFillColor(img: Img, color: string): void {
  const data = bgData(img);
  const f = data && findFill(data.bgKey);
  if (!data || !f || data.fill.mode !== 'color') return;
  f.set({ fill: color });
  img.erData = patchBgData(img.erData, 'fill', { color });
  editor.canvas.requestRenderAll();
  editor.bumpSelection();
}

// ---------- pincel ----------

/** Convierte los comandos de un trazo de Fabric en un Path2D (coordenadas de escena). */
function toPath2D(path: Path): Path2D {
  const p2d = new Path2D();
  for (const cmd of path.path) {
    const [t, ...a] = cmd as unknown as [string, ...number[]];
    const n = a as number[];
    if (t === 'M') p2d.moveTo(n[0]!, n[1]!);
    else if (t === 'L') p2d.lineTo(n[0]!, n[1]!);
    else if (t === 'Q') p2d.quadraticCurveTo(n[0]!, n[1]!, n[2]!, n[3]!);
    else if (t === 'C') p2d.bezierCurveTo(n[0]!, n[1]!, n[2]!, n[3]!, n[4]!, n[5]!);
  }
  return p2d;
}

/** Suma un trazo de pincel (Recuperar o Borrar) al recorte y recompone. */
export async function addStroke(img: Img, path: Path, mode: BrushMode): Promise<void> {
  const data = bgData(img);
  if (!data) return;
  const c = await ensureCache(data);
  // Escena → píxeles de la máscara: inversa de la transformación de la imagen, luego centro y escala.
  const inv = fabric.util.invertTransform(img.calcTransformMatrix());
  const k = c.mask.width / img.width;
  const m = fabric.util.multiplyTransformMatrices(
    [k, 0, 0, k, (img.width / 2) * k, (img.height / 2) * k],
    inv,
  );
  c.strokes.length = Math.min(c.strokes.length, data.edits); // descarta trazos deshechos
  c.strokes.push({ path: toPath2D(path), m, width: path.strokeWidth, mode });
  img.erData = { ...img.erData, edits: c.strokes.length };
  await recompose(img);
}

export const brushColor = (mode: BrushMode): string =>
  mode === 'restore' ? 'rgba(61,220,151,.55)' : 'rgba(255,79,123,.55)';
