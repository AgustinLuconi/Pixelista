// Plantillas, miniaturas, tamaños y marcos para fotos (lo que no es interfaz).
import * as fabric from 'fabric';
import type { FabricObject } from 'fabric';
import { editor } from '@/core/editor';
import type { PxObject } from '@/core/types';
import { uid } from '@/core/util';
import type { TemplateData, TemplateDef } from './library';

/** Descripciones de fuente ("italic 700 40px "Inter"") que usa una lista de objetos. */
export function fontSpecs(objects: readonly FabricObject[]): string[] {
  const specs = new Set<string>();
  const walk = (o: FabricObject) => {
    if (o instanceof fabric.FabricText)
      specs.add(`${o.fontStyle === 'italic' ? 'italic ' : ''}${o.fontWeight} 40px "${o.fontFamily}"`);
    if (o instanceof fabric.Group) o.getObjects().forEach(walk);
  };
  objects.forEach(walk);
  return [...specs];
}

const loadedFonts = new Set<string>();

/** Carga las fuentes que faltan. Devuelve true si cargó alguna (hay que volver a medir el texto). */
export async function ensureFonts(objects: readonly FabricObject[]): Promise<boolean> {
  const pending = fontSpecs(objects).filter((s) => !loadedFonts.has(s));
  if (!pending.length || typeof document === 'undefined' || !document.fonts) return false;
  const timeout = new Promise<void>((r) => setTimeout(r, 4000));
  await Promise.race([Promise.all(pending.map((s) => document.fonts.load(s).catch(() => null))), timeout]);
  pending.forEach((s) => loadedFonts.add(s));
  fabric.cache.clearFontCache();
  return true;
}

/** true si todas las fuentes de los textos ya están disponibles (si no, se ven con una fuente de reemplazo). */
export function fontsReady(objects: readonly FabricObject[]): boolean {
  if (typeof document === 'undefined' || !document.fonts) return true;
  try {
    return fontSpecs(objects).every((s) => document.fonts.check(s));
  } catch {
    return true;
  }
}

/** Construye una plantilla con las fuentes ya cargadas (si faltaban, la vuelve a construir). */
export async function buildTemplate(tpl: TemplateDef): Promise<TemplateData> {
  let data = tpl.build();
  if (await ensureFonts(data.objects)) data = tpl.build();
  return data;
}

const isSlot = (o: FabricObject) => (o as PxObject).erRole === 'image-slot';

// ---------- miniaturas (se guardan mientras dure la sesión) ----------
const thumbs = new Map<string, string>();
const pendingThumbs = new Map<string, Promise<string>>();

/** Lado máximo de una miniatura (px). */
export const THUMB_SIDE = 360;

export const cachedThumb = (id: string): string | undefined => thumbs.get(id);

/** Cola de tareas que corren de a una, con una pausa entre tareas para que la interfaz respire. */
export function serialQueue(pause: () => Promise<void> = () => new Promise((r) => setTimeout(r, 16))) {
  let tail: Promise<unknown> = Promise.resolve();
  return function run<T>(task: () => Promise<T>): Promise<T> {
    const p = tail.then(task);
    tail = p.then(pause, pause);
    return p;
  };
}

const thumbQueue = serialQueue();

/** Dibuja la miniatura de una plantilla en un lienzo aparte (JPG de hasta 360 px), de a una por vez. */
export function renderThumb(tpl: TemplateDef): Promise<string> {
  const hit = thumbs.get(tpl.id);
  if (hit) return Promise.resolve(hit);
  let p = pendingThumbs.get(tpl.id);
  if (!p) {
    p = thumbQueue(() => drawThumb(tpl)).finally(() => pendingThumbs.delete(tpl.id));
    pendingThumbs.set(tpl.id, p);
  }
  return p;
}

async function drawThumb(tpl: TemplateDef): Promise<string> {
  const data = await buildTemplate(tpl);
  // Se dibuja directo al tamaño de la miniatura (con zoom): no se crea un lienzo de 1920 px por plantilla.
  const k = Math.min(1, THUMB_SIDE / Math.max(data.width, data.height));
  const el = document.createElement('canvas');
  const sc = new fabric.StaticCanvas(el, {
    width: Math.round(data.width * k),
    height: Math.round(data.height * k),
    enableRetinaScaling: false,
    renderOnAddRemove: false,
    backgroundColor: data.background,
  });
  try {
    sc.setZoom(k);
    sc.add(...data.objects);
    // Los huecos para fotos se ven con un ícono de imagen para que se entienda que van fotos.
    for (const o of data.objects.filter(isSlot)) {
      const s = Math.min(o.width, o.height) * 0.3;
      const ico = new fabric.Path('M2 5h20v14H2z M5 16l5-6 4 4 3-3 4 5', {
        left: o.left + o.width / 2,
        top: o.top + o.height / 2,
        originX: 'center',
        originY: 'center',
        fill: '',
        stroke: 'rgba(255,255,255,0.85)',
        strokeWidth: 1.4,
        strokeLineJoin: 'round',
        scaleX: s / 24,
        scaleY: s / 24,
      });
      sc.insertAt(sc.getObjects().indexOf(o) + 1, ico);
    }
    sc.renderAll();
    const url = sc.toDataURL({ format: 'jpeg', quality: 0.85, multiplier: 1 });
    // Si alguna fuente no llegó (sin conexión), no se guarda: la próxima vez se vuelve a dibujar bien.
    if (fontsReady(data.objects)) thumbs.set(tpl.id, url);
    return url;
  } finally {
    void sc.dispose();
  }
}

// ---------- aplicar ----------
/** Cómo se deshace en este equipo (para el aviso después de aplicar una plantilla). */
export function undoHint(env: { mac: boolean; touch: boolean }): string {
  if (env.touch) return 'Podés deshacer con el botón Deshacer.';
  return env.mac ? 'Podés deshacer con ⌘Z.' : 'Podés deshacer con Ctrl+Z.';
}

/** Aviso al aplicar una plantilla: si reemplazó algo, recuerda que se puede deshacer. */
export function appliedMessage(replaced: boolean, hasSlots: boolean, hint: string, touch = false): string {
  if (replaced) return `Plantilla aplicada. ${hint}`;
  if (hasSlots && touch) return 'Listo. Tocá un marco para agregar tu foto.';
  return hasSlots
    ? 'Listo. Tocá un marco y elegí "Poner foto" (o hacé doble clic) para poner tu foto.'
    : 'Listo. Tocá un texto para editarlo.';
}

function deviceEnv(): { mac: boolean; touch: boolean } {
  if (typeof navigator === 'undefined') return { mac: false, touch: false };
  const mac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return { mac, touch };
}

let applying = false;

/**
 * Reemplaza el diseño por la plantilla en un solo paso del historial (Ctrl+Z vuelve al diseño anterior).
 * No pregunta: si había algo, avisa que se puede deshacer.
 */
export async function applyTemplate(tpl: TemplateDef): Promise<void> {
  if (applying) return; // doble toque: una sola plantilla por vez
  applying = true;
  const b = editor.busy('Armando la plantilla…');
  try {
    const data = await buildTemplate(tpl);
    const c = editor.canvas;
    // Lo que estaba a medio cambiar (por ejemplo, un texto en edición) queda guardado como su propio paso.
    c.discardActiveObject();
    editor.commit();
    const replaced = c.getObjects().length > 0;
    editor.batch(() => {
      c.remove(...c.getObjects());
      editor.resize(data.width, data.height);
      c.backgroundColor = data.background || '#ffffff';
      c.add(...data.objects);
    });
    editor.fit();
    c.requestRenderAll();
    editor.commit();
    editor.bumpSelection();
    const env = deviceEnv();
    editor.toast(appliedMessage(replaced, data.objects.some(isSlot), undoHint(env), env.touch), 'ok');
  } catch (e) {
    console.error(e);
    editor.toast('No se pudo aplicar la plantilla', 'err');
  } finally {
    applying = false;
    b.done();
  }
}

/** Empieza un diseño en blanco del tamaño pedido, en un solo paso que se puede deshacer. */
export function startBlank(w: number, h: number): void {
  const c = editor.canvas;
  c.discardActiveObject();
  editor.commit();
  editor.batch(() => {
    c.remove(...c.getObjects());
    editor.resize(w, h);
    c.backgroundColor = '#ffffff';
  });
  editor.fit();
  c.requestRenderAll();
  editor.commit();
  editor.bumpSelection();
}

// ---------- marcos para fotos ----------
/** Agrega un marco vacío (cuadrado o redondo) en el centro del diseño. */
export function addFrame(round: boolean): void {
  const s = Math.round(Math.min(editor.width, editor.height) * 0.5);
  const f = new fabric.Rect({
    left: (editor.width - s) / 2,
    top: (editor.height - s) / 2,
    width: s,
    height: s,
    rx: round ? s / 2 : 0,
    ry: round ? s / 2 : 0,
    fill: '#d9dce3',
    strokeWidth: 0,
    lockRotation: true,
  }) as fabric.Rect & PxObject;
  f.id = uid('slot');
  f.erRole = 'image-slot';
  f.erData = { slot: true };
  f.setControlVisible('mtr', false);
  editor.add(f);
}
