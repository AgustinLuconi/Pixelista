// Estado y acciones del creador de stickers. Vive fuera del panel para sobrevivir al cambio de herramienta.
import { createElement } from 'react';
import { create } from 'zustand';
import type { FabricImage, FabricObject } from 'fabric';
import { editor } from '@/core/editor';
import { uiActions } from '@/core/store';
import type { PxObject } from '@/core/types';
import { nextFrame, uid } from '@/core/util';
import {
  buildSticker,
  hasTransparency,
  MARGIN,
  shapeClip,
  STICKER,
  thumbnail,
  toCanvasFit,
  trimCanvas,
  type StickerLook,
  type StickerShape,
} from './engine';

export interface StickerOpts extends StickerLook {
  /** Recortar el sujeto automáticamente (IA). */
  auto: boolean;
  /** Forma si no se recorta. */
  shape: StickerShape;
}

export const DEFAULT_OPTS: StickerOpts = {
  auto: true,
  shape: 'rounded',
  thickness: 14,
  color: '#ffffff',
  shadow: true,
  rotation: 0,
};

interface StickerUI {
  opts: StickerOpts;
  /** Texto que describe la foto elegida. */
  label: string;
  /** Miniatura del último sticker generado. */
  preview: HTMLCanvasElement | null;
  caption: string;
  font: 'Bangers' | 'Anton';
  /** Resultado de la última descarga para WhatsApp (peso final). */
  lastExport: { text: string; ok: boolean } | null;
}

export const useSticker = create<StickerUI>(() => ({
  opts: { ...DEFAULT_OPTS },
  label: 'Todavía no elegiste ninguna foto.',
  preview: null,
  caption: '',
  font: 'Bangers',
  lastExport: null,
}));

type StickerImage = FabricImage & PxObject;

interface SourceInfo {
  source: HTMLCanvasElement | null;
  sourceKey: string;
  cutout: HTMLCanvasElement | null;
  cutoutKey: string | null;
}

/** Estado que no se dibuja: la foto, el recorte en caché y el último resultado. */
const mod: SourceInfo & { result: HTMLCanvasElement | null; lastSid: string | null } = {
  source: null,
  sourceKey: '',
  cutout: null,
  cutoutKey: null,
  result: null,
  lastSid: null,
};

/** Fuente de cada sticker colocado (por erData.sid), para retocarlo al volver a seleccionarlo. */
const placed = new Map<string, SourceInfo & { opts: StickerOpts }>();

const opts = () => useSticker.getState().opts;
export const setOpts = (patch: Partial<StickerOpts>) =>
  useSticker.setState((s) => ({ opts: { ...s.opts, ...patch } }));

/** Último resultado generado (para pruebas y para colocar). */
export const currentResult = () => mod.result;

export function setSource(canvas: HTMLCanvasElement | HTMLImageElement, label: string): Promise<unknown> {
  mod.source = toCanvasFit(canvas, 2048);
  mod.sourceKey = uid('src');
  mod.cutout = null;
  mod.cutoutKey = null;
  mod.result = null;
  useSticker.setState({ label, preview: null });
  return regenerate({ place: false });
}

async function getSubject(src: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  const o = opts();
  if (!o.auto) return shapeClip(src, o.shape);
  if (hasTransparency(src)) return src; // ya viene recortada
  if (mod.cutout && mod.cutoutKey === mod.sourceKey) return mod.cutout;
  const { services } = await import('@/services');
  // La primera vez se baja el modelo: el aviso lo dice para que nadie piense que se colgó.
  const b = editor.busy(
    services.ai.isSegmentationReady()
      ? 'Recortando el sujeto…'
      : 'Descargando el modelo de IA (solo la primera vez)…',
  );
  try {
    const cut = await services.ai.removeBackground(src, {
      onProgress: (f, t) => b.update(typeof f === 'number' ? f : null, t),
    });
    if (!cut.width) throw new Error('Recorte vacío');
    // Si no encontró sujeto (no hay transparencia), usamos la foto con forma.
    if (trimCanvas(cut) === cut && !hasTransparency(cut)) throw new Error('Sin sujeto');
    mod.cutout = cut;
    mod.cutoutKey = mod.sourceKey;
    return cut;
  } catch (e) {
    console.warn('Recorte automático no disponible:', e);
    editor.toast(
      'No se pudo recortar solo: usé la foto con bordes redondeados. También podés subir un PNG con fondo transparente.',
      'err',
    );
    setOpts({ auto: false });
    return shapeClip(src, opts().shape);
  } finally {
    b.done();
  }
}

/** Sticker colocado que se actualiza al cambiar las opciones (el último colocado o seleccionado). */
function lastPlaced(): StickerImage | null {
  if (!mod.lastSid || !editor.mounted) return null;
  const o = editor.canvas
    .getObjects()
    .find((x) => (x as PxObject).erRole === 'sticker' && (x as PxObject).erData?.sid === mod.lastSid);
  return (o as StickerImage | undefined) ?? null;
}

function remember(obj: StickerImage): void {
  const sid = typeof obj.erData?.sid === 'string' ? obj.erData.sid : uid('stk');
  obj.erData = { ...(obj.erData ?? {}), sid };
  mod.lastSid = sid;
  placed.set(sid, {
    source: mod.source,
    sourceKey: mod.sourceKey,
    cutout: mod.cutout,
    cutoutKey: mod.cutoutKey,
    opts: { ...opts() },
  });
}

async function updatePlaced(obj: StickerImage, canvas: HTMLCanvasElement): Promise<void> {
  const center = obj.getCenterPoint();
  let k = obj.scaleX; // misma escala de píxeles: el sujeto no cambia de tamaño al cambiar el borde
  await obj.setSrc(canvas.toDataURL('image/png'));
  // En un sticker de 512 lo reencuadramos para respetar el margen.
  if (obj.erData?.fit)
    k = Math.min((editor.width - 2 * MARGIN) / obj.width, (editor.height - 2 * MARGIN) / obj.height);
  obj.set({ scaleX: k, scaleY: k, cropX: 0, cropY: 0 });
  obj.setPositionByOrigin(center, 'center', 'center');
  obj.setCoords();
  remember(obj);
  editor.canvas.requestRenderAll();
  editor.commit();
  editor.bumpSelection();
}

// Pedidos de regeneración: se ejecutan de a uno y, si llegan varios seguidos, solo el último.
let seq = 0;
let wantPlace = false;
let chain: Promise<unknown> = Promise.resolve();

/** Vuelve a generar el sticker. place: también actualiza el sticker ya colocado en el lienzo. */
export function regenerate({ place = true } = {}): Promise<unknown> {
  const my = ++seq;
  if (place) wantPlace = true;
  const run = chain.then(async () => {
    const src = mod.source;
    if (my !== seq || !src) return; // hay un pedido más nuevo
    const doPlace = wantPlace;
    wantPlace = false;
    try {
      const subject = await getSubject(src);
      await nextFrame();
      const res = buildSticker(subject, opts());
      mod.result = res;
      useSticker.setState({ preview: thumbnail(res) });
      const obj = doPlace ? lastPlaced() : null;
      if (obj) await updatePlaced(obj, res);
    } catch (e) {
      console.error(e);
      editor.toast('No se pudo generar el sticker', 'err');
    }
  });
  chain = run;
  return run;
}

/** Espera a que terminen todas las regeneraciones pendientes. */
export async function settle(): Promise<HTMLCanvasElement | null> {
  let c: Promise<unknown>;
  do {
    c = chain;
    await c;
  } while (c !== chain);
  return mod.result;
}

/** Coloca el sticker: en un lienzo nuevo de 512 × 512 transparente o en el diseño actual. */
export async function place(newDesign: boolean): Promise<void> {
  if (!mod.source) return editor.toast('Primero subí una foto o elegí una imagen');
  if (!mod.result) void regenerate({ place: false });
  const res = await settle();
  if (!res) return;
  const doIt = async () => {
    if (newDesign) editor.newDesign(STICKER, STICKER, null, { keepHistory: true });
    const m = newDesign ? (STICKER - 2 * MARGIN) / STICKER : 0.8;
    const obj = (await editor.batchAsync(() =>
      editor.addImage(res, {
        fit: 'contain',
        margin: m,
        props: { erRole: 'sticker', erData: { fit: newDesign } },
      }),
    )) as StickerImage;
    // addImage no agranda: si el sticker es chico, lo llevamos al tamaño del margen.
    if (newDesign) {
      const s = Math.min((STICKER - 2 * MARGIN) / obj.width, (STICKER - 2 * MARGIN) / obj.height);
      obj.set({ scaleX: s, scaleY: s });
      editor.centerObject(obj);
    }
    remember(obj);
    editor.commit();
    editor.bumpSelection();
    editor.toast('Sticker listo', 'ok');
  };
  if (newDesign && editor.canvas.getObjects().length) {
    uiActions.dialog(
      'Nuevo sticker',
      createElement(
        'p',
        { className: 'm-0' },
        'Esto reemplaza el diseño actual por un lienzo transparente de 512 × 512. ¿Seguimos?',
      ),
      [
        { label: 'Cancelar', onClick: (close) => close() },
        {
          label: 'Sí, crear sticker',
          primary: true,
          onClick: (close) => {
            close();
            void doIt();
          },
        },
      ],
    );
  } else await doIt();
}

/** Al seleccionar un sticker colocado, recupera su foto y sus opciones para retocarlo. */
export function adopt(target: FabricObject | null): void {
  const t = target as PxObject | null;
  const sid = t?.erRole === 'sticker' ? t.erData?.sid : undefined;
  const info = typeof sid === 'string' ? placed.get(sid) : undefined;
  if (!info || sid === mod.lastSid) return;
  mod.lastSid = sid as string;
  mod.source = info.source;
  mod.sourceKey = info.sourceKey;
  mod.cutout = info.cutout;
  mod.cutoutKey = info.cutoutKey;
  mod.result = null;
  useSticker.setState({ opts: { ...info.opts }, label: 'Editando el sticker seleccionado.', preview: null });
  void regenerate({ place: false });
}
