// Fotos dentro de marcos (celdas de collage y huecos de plantillas).
// La foto se recorta con cropX/cropY para que su caja coincida con el marco (así los clics no
// pisan a los marcos vecinos) y lleva un clipPath relativo para las esquinas redondeadas.
// Arrastrar la foto la desplaza DENTRO del marco; el zoom se maneja con setPhotoZoom().
// Todo queda en propiedades que se serializan (crop, tamaño, clipPath, erData), así que
// sobrevive a deshacer/rehacer y a recargar la página sin reconstruir nada.
import * as fabric from 'fabric';
import type { FabricImage, FabricObject } from 'fabric';
import { editor, isImage, type ImageSource } from '@/core/editor';
import type { PxObject } from '@/core/types';
import { clamp, uid } from '@/core/util';

// ---------- matemática pura (sin Fabric) ----------

/** Caja de un marco en px del diseño. r: radio de las esquinas. */
export interface FrameGeo {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

export interface Size {
  w: number;
  h: number;
}

export interface CropResult {
  /** Escala de la imagen (px del diseño por px del bitmap). */
  scale: number;
  cropX: number;
  cropY: number;
  /** Ancho y alto del recorte, en px del bitmap. */
  width: number;
  height: number;
  zoom: number;
  /** Centro del recorte, de 0 a 1. */
  cx: number;
  cy: number;
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 5;

/**
 * Recorte que hace que una imagen de tamaño `nat` cubra un marco `frame`,
 * con zoom (≥ 1) y centro del recorte (cx, cy de 0 a 1). El centro se corrige para no salirse.
 */
export function coverCrop(nat: Size, frame: Size, zoom = 1, cx = 0.5, cy = 0.5): CropResult {
  const z = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  const scale = Math.max(frame.w / nat.w, frame.h / nat.h) * z;
  const width = Math.min(nat.w, frame.w / scale);
  const height = Math.min(nat.h, frame.h / scale);
  const cropX = clamp(cx * nat.w - width / 2, 0, nat.w - width);
  const cropY = clamp(cy * nat.h - height / 2, 0, nat.h - height);
  return {
    scale,
    cropX,
    cropY,
    width,
    height,
    zoom: z,
    cx: (cropX + width / 2) / nat.w,
    cy: (cropY + height / 2) / nat.h,
  };
}

/** Desplaza un recorte (dx, dy en px del diseño) sin dejar que se salga del bitmap. */
export function panCrop(
  nat: Size,
  crop: { cropX: number; cropY: number; width: number; height: number },
  scale: number,
  dx: number,
  dy: number,
): { cropX: number; cropY: number; cx: number; cy: number } {
  const cropX = clamp(crop.cropX - dx / scale, 0, Math.max(0, nat.w - crop.width));
  const cropY = clamp(crop.cropY - dy / scale, 0, Math.max(0, nat.h - crop.height));
  return {
    cropX,
    cropY,
    cx: (cropX + crop.width / 2) / nat.w,
    cy: (cropY + crop.height / 2) / nat.h,
  };
}

/** ¿El color de relleno es claro? (para elegir el color del texto de ayuda). */
export function isLightColor(fill: unknown): boolean {
  if (typeof fill !== 'string' || !fill) return false;
  try {
    const [r, g, b, a] = new fabric.Color(fill).getSource();
    return a < 0.5 ? false : 0.299 * r + 0.587 * g + 0.114 * b > 150;
  } catch {
    return false;
  }
}

// ---------- marcos y fotos en el lienzo ----------

/** Rol de la foto según el rol del marco. */
export const PHOTO_ROLE = { 'collage-cell': 'collage-photo', 'image-slot': 'slot-photo' } as const;
export type FrameRole = keyof typeof PHOTO_ROLE;
export const FRAME_ROLES = Object.keys(PHOTO_ROLE) as FrameRole[];
const PHOTO_ROLES: string[] = Object.values(PHOTO_ROLE);

/** Datos que guarda una foto enmarcada en erData. */
export interface PhotoData {
  frameId: string;
  frame: FrameGeo;
  zoom: number;
  cx: number;
  cy: number;
  index?: number;
  [key: string]: unknown;
}

export type Frame = PxObject & { erRole: FrameRole };
export type FramedPhoto = FabricImage & PxObject & { erData: PhotoData };

export const isFrame = (o: FabricObject | null | undefined): o is Frame =>
  !!o && FRAME_ROLES.includes((o as PxObject).erRole as FrameRole);

export const isFramedPhoto = (o: FabricObject | null | undefined): o is FramedPhoto =>
  isImage(o) && PHOTO_ROLES.includes(o.erRole ?? '') && !!o.erData?.frame;

/** Tamaño natural del bitmap original de una imagen Fabric. */
function natural(img: FabricImage): Size {
  const e = (img._originalElement ?? img.getElement()) as HTMLImageElement | HTMLCanvasElement | undefined;
  const w = e instanceof HTMLImageElement ? e.naturalWidth : e?.width;
  const h = e instanceof HTMLImageElement ? e.naturalHeight : e?.height;
  return { w: w || img.width, h: h || img.height };
}

/** Geometría de un marco (rect sin rotación). */
export function frameGeometry(frame: FabricObject): FrameGeo {
  const w = frame.width * frame.scaleX;
  const h = frame.height * frame.scaleY;
  const rx = (frame as fabric.Rect).rx || 0;
  return { x: frame.left, y: frame.top, w, h, r: Math.min(rx * frame.scaleX, w / 2, h / 2) };
}

/** Ubica la foto para que cubra el marco, respetando zoom y centro del recorte. */
export function fitPhoto(
  img: FabricImage & PxObject,
  frame: FrameGeo,
  opts: { zoom?: number; cx?: number; cy?: number } = {},
): FabricImage {
  const d = (img.erData ?? {}) as Partial<PhotoData>;
  const crop = coverCrop(
    natural(img),
    frame,
    opts.zoom ?? d.zoom ?? 1,
    opts.cx ?? d.cx ?? 0.5,
    opts.cy ?? d.cy ?? 0.5,
  );
  const s = crop.scale;
  img.set({
    originX: 'left',
    originY: 'top',
    left: frame.x,
    top: frame.y,
    angle: 0,
    skewX: 0,
    skewY: 0,
    flipX: false,
    flipY: false,
    scaleX: s,
    scaleY: s,
    width: crop.width,
    height: crop.height,
    cropX: crop.cropX,
    cropY: crop.cropY,
    hasControls: false,
    lockScalingX: true,
    lockScalingY: true,
    lockRotation: true,
    hoverCursor: 'move',
  });
  img.clipPath =
    frame.r > 0.5
      ? new fabric.Rect({
          originX: 'center',
          originY: 'center',
          left: 0,
          top: 0,
          width: crop.width,
          height: crop.height,
          rx: frame.r / s,
          ry: frame.r / s,
          strokeWidth: 0,
        })
      : undefined;
  img.erData = { ...d, frame: { ...frame }, zoom: crop.zoom, cx: crop.cx, cy: crop.cy };
  img.dirty = true;
  img.setCoords();
  return img;
}

/** Desplaza el recorte (dx, dy en px del diseño) manteniendo la foto dentro del marco. */
function panPhoto(img: FramedPhoto, start: { cropX: number; cropY: number }, dx: number, dy: number): void {
  const nat = natural(img);
  const p = panCrop(nat, { ...start, width: img.width, height: img.height }, img.scaleX, dx, dy);
  const f = img.erData.frame;
  img.set({ left: f.x, top: f.y, cropX: p.cropX, cropY: p.cropY });
  img.erData = { ...img.erData, cx: p.cx, cy: p.cy };
  img.dirty = true;
  img.setCoords();
}

/** Cambia el zoom de una foto enmarcada (sin guardar: llamá editor.commit() al soltar). */
export function setPhotoZoom(img: FabricObject | null, zoom: number): void {
  if (!isFramedPhoto(img)) return;
  fitPhoto(img, img.erData.frame, { zoom });
  editor.canvas.requestRenderAll();
}

/** Foto que ocupa un marco. */
export function photoOf(frame: FabricObject): FramedPhoto | null {
  const id = (frame as PxObject).id;
  if (!id) return null;
  return (editor.canvas.getObjects().find((o) => isFramedPhoto(o) && o.erData.frameId === id) ??
    null) as FramedPhoto | null;
}

/** Marco de una foto (si sigue existiendo). */
export function frameOf(photo: FabricObject | null): Frame | null {
  if (!isFramedPhoto(photo)) return null;
  return (editor.canvas.getObjects().find((o) => isFrame(o) && o.id === photo.erData.frameId) ??
    null) as Frame | null;
}

/** Datos extra que cada herramienta suma a las fotos de sus marcos. */
const extraFor: Partial<Record<FrameRole, (frame: Frame) => Record<string, unknown>>> = {};
export function registerFrameExtra(role: FrameRole, fn: (frame: Frame) => Record<string, unknown>): void {
  extraFor[role] = fn;
}
const extraOf = (frame: Frame) => extraFor[frame.erRole]?.(frame) ?? {};

/**
 * Pone una imagen (File, Blob, dataURL o FabricImage ya creada) dentro de un marco.
 * Reemplaza la foto anterior de ese marco. No guarda en el historial (llamá editor.commit()).
 */
export async function placeInFrame(
  frame: Frame,
  src: ImageSource | FabricImage,
  extra: Record<string, unknown> = extraOf(frame),
): Promise<FramedPhoto> {
  const c = editor.canvas;
  if (!frame.id) frame.id = uid('fr');
  const img = (
    src instanceof fabric.FabricImage ? src : await fabric.FabricImage.fromURL(await editor.toDataURL(src))
  ) as FabricImage & PxObject;
  const old = photoOf(frame);
  if (old && old !== img) c.remove(old);
  img.erRole = PHOTO_ROLE[frame.erRole];
  img.erData = { frameId: frame.id, zoom: 1, cx: 0.5, cy: 0.5, ...extra };
  fitPhoto(img, frameGeometry(frame));
  if (!c.getObjects().includes(img)) c.add(img);
  c.moveObjectTo(img, c.getObjects().indexOf(frame) + 1);
  return img as FramedPhoto;
}

/** Quita la foto de su marco (el núcleo guarda el paso). */
export function removePhoto(p: FabricObject | null): void {
  if (!isFramedPhoto(p)) return;
  editor.canvas.remove(p);
  editor.canvas.requestRenderAll();
}

/** Convierte la foto en una imagen común, que se mueve y escala libremente. */
export function detachPhoto(p: FabricObject | null): void {
  if (!isFramedPhoto(p)) return;
  const img = p as FabricImage & PxObject;
  img.set({
    hasControls: true,
    lockScalingX: false,
    lockScalingY: false,
    lockRotation: false,
    hoverCursor: null,
  });
  img.erRole = undefined;
  img.erData = undefined;
  img.setCoords();
  editor.canvas.requestRenderAll();
  editor.commit();
  editor.bumpSelection();
  editor.toast('Ahora la foto se mueve y escala libremente');
}

/** Pone una foto en un marco, la selecciona y guarda el paso. */
export async function fillFrame(frame: Frame, src: ImageSource): Promise<void> {
  const b = editor.busy('Agregando foto…');
  try {
    const img = await editor.batchAsync(() => placeInFrame(frame, src));
    editor.canvas.setActiveObject(img);
    editor.canvas.requestRenderAll();
    editor.commit();
    editor.bumpSelection();
  } catch (e) {
    console.error(e);
    editor.toast('No se pudo abrir la imagen', 'err');
  } finally {
    b.done();
  }
}

// ---------- selector de archivos para "tocá para agregar foto" ----------
let picker: HTMLInputElement | null = null;
export function pickImageFor(frame: Frame): void {
  if (!picker) {
    picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = 'image/*';
    picker.hidden = true;
    picker.dataset.framePicker = '';
    document.body.append(picker);
  }
  const input = picker;
  input.onchange = () => {
    const f = input.files?.[0];
    input.value = '';
    if (f) void fillFrame(frame, f);
  };
  input.click();
}

// ---------- ganchos globales sobre el lienzo (se instalan una sola vez) ----------
const hooked = new WeakSet<fabric.Canvas>();
const panStart = new WeakMap<FabricObject, { cropX: number; cropY: number }>();
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Instala los ganchos apenas el editor esté montado (se puede llamar varias veces). */
export function ensureFrameHooks(): void {
  if (editor.mounted) return installFrameHooks();
  const off = editor.on('change', () => {
    if (!editor.mounted) return;
    off();
    installFrameHooks();
  });
}

export function installFrameHooks(): void {
  if (!editor.mounted) return;
  const c = editor.canvas;
  if (hooked.has(c)) return;
  hooked.add(c);

  // Arrastrar una foto enmarcada = mover el encuadre dentro del marco.
  c.on('object:moving', (e) => {
    const o = e.target;
    if (isFramedPhoto(o) && !o.group) {
      const f = o.erData.frame;
      let start = panStart.get(o);
      if (!start) panStart.set(o, (start = { cropX: o.cropX, cropY: o.cropY }));
      panPhoto(o, start, o.left - f.x, o.top - f.y);
    } else followFrame(o);
  });
  c.on('object:scaling', (e) => followFrame(e.target));
  c.on('mouse:up', () => {
    for (const o of c.getObjects()) panStart.delete(o);
  });

  // Si alguien movió la foto por código (flechas) o le cambió el bitmap, la volvemos a encuadrar.
  let healCommit: ReturnType<typeof setTimeout> | undefined;
  c.on('before:render', () => {
    for (const o of c.getObjects()) {
      if (!isFramedPhoto(o) || o.group || panStart.has(o)) continue;
      // El marco cambió (por ejemplo, al adaptar el diseño a otro tamaño): la foto lo sigue.
      const fr = frameOf(o);
      const moved = !!fr && !fr.angle && !fr.group && !sameGeo(frameGeometry(fr), o.erData.frame);
      if (fr && moved) o.erData = { ...o.erData, frame: frameGeometry(fr) };
      const f = o.erData.frame;
      const badSize =
        moved ||
        Math.abs(o.width * o.scaleX - f.w) > 0.5 ||
        Math.abs(o.height * o.scaleY - f.h) > 0.5 ||
        o.angle;
      if (badSize) {
        fitPhoto(o, f);
        clearTimeout(healCommit);
        healCommit = setTimeout(() => editor.commit(), 0);
      } else if (Math.abs(o.left - f.x) > 0.01 || Math.abs(o.top - f.y) > 0.01) {
        panPhoto(o, { cropX: o.cropX, cropY: o.cropY }, o.left - f.x, o.top - f.y);
      }
    }
  });

  // Imagen nueva (subida u "Abrir imagen") con un marco seleccionado: va adentro del marco.
  editor.on('object-added', (detail) => {
    const o = detail as (FabricObject & PxObject) | undefined;
    const a = c.getActiveObject();
    if (!isImage(o) || o.erRole || !isFrame(a)) return;
    void Promise.resolve().then(async () => {
      if (!c.getObjects().includes(o) || !c.getObjects().includes(a)) return;
      await editor.batchAsync(() => placeInFrame(a, o));
      c.setActiveObject(o);
      c.requestRenderAll();
      editor.commit();
      editor.bumpSelection();
    });
  });

  // Celda de collage vacía: un toque (con cualquier herramienta abierta) abre el selector de fotos,
  // como dice el texto de ayuda. Arrastrar o hacer una selección no cuenta.
  c.on('mouse:up', (e) => {
    const t = e.target;
    if (!e.isClick || c.isDrawingMode || !opensOnTap(t) || photoOf(t)) return;
    if ('button' in e.e && (e.e as MouseEvent).button > 0) return;
    pickImageFor(t);
  });

  // Doble clic en un marco vacío: abre el selector de fotos (las celdas ya lo abren con un toque).
  c.on('mouse:dblclick', (e) => {
    const t = e.target;
    if (isFrame(t) && !opensOnTap(t) && !photoOf(t)) pickImageFor(t);
  });

  // Texto de ayuda sobre los marcos vacíos (se dibuja encima, no se guarda ni se exporta).
  c.on('after:render', ({ ctx }) => {
    if (ctx !== c.getContext()) return;
    const objs = c.getObjects();
    const filled = new Set(objs.filter(isFramedPhoto).map((o) => o.erData.frameId));
    const frames = objs.filter((o) => isFrame(o) && o.visible !== false && !filled.has(o.id ?? ''));
    if (!frames.length) return;
    const v = c.viewportTransform;
    ctx.save();
    ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
    for (const f of frames) drawHint(ctx, f as Frame, editor.zoom);
    ctx.restore();
  });
}

/** Marcos que se llenan con un solo toque (las celdas del collage; los huecos de plantilla, con doble). */
export const opensOnTap = (o: FabricObject | null | undefined): o is Frame =>
  isFrame(o) && o.erRole === 'collage-cell';

const sameGeo = (a: FrameGeo, b: FrameGeo) =>
  Math.abs(a.x - b.x) < 0.01 &&
  Math.abs(a.y - b.y) < 0.01 &&
  Math.abs(a.w - b.w) < 0.5 &&
  Math.abs(a.h - b.h) < 0.5 &&
  Math.abs(a.r - b.r) < 0.5;

/** Si se mueve o escala un marco con foto, la foto lo sigue. */
function followFrame(o: FabricObject | undefined): void {
  if (!isFrame(o) || o.angle) return;
  const p = photoOf(o);
  if (p) fitPhoto(p, frameGeometry(o));
}

function drawHint(ctx: CanvasRenderingContext2D, frame: Frame, zoom: number): void {
  if (frame.group) return;
  const { x, y, w, h } = frameGeometry(frame);
  if (w * zoom < 40 || h * zoom < 30) return;
  const light = isLightColor(frame.fill);
  const ink = light ? 'rgba(40,40,52,.62)' : 'rgba(255,255,255,.92)';
  const label =
    frame.erRole === 'collage-cell'
      ? 'Tocá para agregar foto'
      : COARSE
        ? 'Tocá dos veces para poner tu foto'
        : 'Doble clic para poner tu foto';
  let fs = clamp(Math.min(w, h) * 0.075, 11 / zoom, 34);
  ctx.font = `600 ${fs}px Inter, sans-serif`;
  let lines = [label];
  if (ctx.measureText(label).width > w * 0.86) {
    const words = label.split(' ');
    const mid = Math.ceil(words.length / 2);
    lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (widest > w * 0.86) {
      fs *= (w * 0.86) / widest;
      ctx.font = `600 ${fs}px Inter, sans-serif`;
    }
  }
  const cx = x + w / 2;
  const r = fs * 1.15;
  const total = r * 2 + fs * 0.6 + lines.length * fs * 1.25;
  const cy = y + h / 2 - total / 2 + r;
  if (!light) {
    ctx.shadowColor = 'rgba(0,0,0,.45)';
    ctx.shadowBlur = fs * 0.4;
  }
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = Math.max(1.5 / zoom, fs * 0.12);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.45, cy);
  ctx.lineTo(cx + r * 0.45, cy);
  ctx.moveTo(cx, cy - r * 0.45);
  ctx.lineTo(cx, cy + r * 0.45);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let ty = cy + r + fs * 0.6 + fs * 0.62;
  for (const l of lines) {
    ctx.fillText(l, cx, ty);
    ty += fs * 1.25;
  }
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
}
