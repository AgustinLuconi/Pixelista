// Fotos dentro de marcos (celdas de collage y huecos de plantillas).
// La foto se recorta con cropX/cropY para que su caja coincida con el marco (así los clics no
// pisan a los marcos vecinos) y lleva un clipPath relativo para las esquinas redondeadas.
// Arrastrar la foto la desplaza DENTRO del marco; el zoom se maneja con setPhotoZoom().
// Todo queda en propiedades que se serializan (crop, tamaño, clipPath, erData), así que
// sobrevive a deshacer/rehacer y a recargar la página sin reconstruir nada.
import { editor } from '../core/editor.js';
import { clamp, uid, el } from '../core/util.js';

const fabric = window.fabric;

/** Rol de la foto según el rol del marco. */
export const PHOTO_ROLE = { 'collage-cell': 'collage-photo', 'image-slot': 'slot-photo' };
export const FRAME_ROLES = Object.keys(PHOTO_ROLE);
const PHOTO_ROLES = Object.values(PHOTO_ROLE);

export const isFrame = o => !!o && FRAME_ROLES.includes(o.erRole);
export const isFramedPhoto = o => !!o && o.type === 'image' && PHOTO_ROLES.includes(o.erRole) && !!o.erData?.frame;

/** Tamaño natural del bitmap original de una imagen Fabric. */
function natural(img) {
  const e = img.getOriginalElement?.() || img._originalElement || img.getElement();
  return { w: e?.naturalWidth || e?.width || img.width, h: e?.naturalHeight || e?.height || img.height };
}

/** Geometría de un marco (rect sin rotación): {x, y, w, h, r}. */
export function frameGeometry(frame) {
  const w = frame.width * frame.scaleX, h = frame.height * frame.scaleY;
  return { x: frame.left, y: frame.top, w, h, r: Math.min((frame.rx || 0) * frame.scaleX, w / 2, h / 2) };
}

/** Ubica la foto para que cubra el marco, respetando zoom (≥1) y centro del recorte (cx, cy de 0 a 1). */
export function fitPhoto(img, frame, { zoom, cx, cy } = {}) {
  const d = img.erData || {};
  zoom = clamp(zoom ?? d.zoom ?? 1, 1, 5); cx = cx ?? d.cx ?? 0.5; cy = cy ?? d.cy ?? 0.5;
  const { w: nw, h: nh } = natural(img);
  const s = Math.max(frame.w / nw, frame.h / nh) * zoom;
  const cw = Math.min(nw, frame.w / s), ch = Math.min(nh, frame.h / s);
  const cropX = clamp(cx * nw - cw / 2, 0, nw - cw), cropY = clamp(cy * nh - ch / 2, 0, nh - ch);
  img.set({
    originX: 'left', originY: 'top', left: frame.x, top: frame.y, angle: 0, skewX: 0, skewY: 0, flipX: false, flipY: false,
    scaleX: s, scaleY: s, width: cw, height: ch, cropX, cropY,
    hasControls: false, lockScalingX: true, lockScalingY: true, lockRotation: true, hoverCursor: 'move',
  });
  img.clipPath = frame.r > 0.5
    ? new fabric.Rect({ originX: 'center', originY: 'center', left: 0, top: 0, width: cw, height: ch, rx: frame.r / s, ry: frame.r / s, strokeWidth: 0 })
    : undefined;
  img.erData = { ...d, frame: { ...frame }, zoom, cx: (cropX + cw / 2) / nw, cy: (cropY + ch / 2) / nh };
  img.dirty = true;
  img.setCoords();
  return img;
}

/** Desplaza el recorte (dx, dy en px del diseño) manteniendo la foto dentro del marco. */
function panPhoto(img, start, dx, dy) {
  const { w: nw, h: nh } = natural(img);
  const cropX = clamp(start.cropX - dx / img.scaleX, 0, Math.max(0, nw - img.width));
  const cropY = clamp(start.cropY - dy / img.scaleY, 0, Math.max(0, nh - img.height));
  const f = img.erData.frame;
  img.set({ left: f.x, top: f.y, cropX, cropY });
  img.erData = { ...img.erData, cx: (cropX + img.width / 2) / nw, cy: (cropY + img.height / 2) / nh };
  img.dirty = true;
  img.setCoords();
}

/** Cambia el zoom de una foto enmarcada (sin guardar en el historial: llamá editor.commit() al soltar). */
export function setPhotoZoom(img, zoom) {
  if (!isFramedPhoto(img)) return;
  fitPhoto(img, img.erData.frame, { zoom });
  editor.canvas.requestRenderAll();
}

/** Busca la foto que ocupa un marco. */
export function photoOf(frame) {
  return editor.canvas.getObjects().find(o => isFramedPhoto(o) && o.erData.frameId === frame.id) || null;
}

/** Marco de una foto (si sigue existiendo). */
export function frameOf(photo) {
  return editor.canvas.getObjects().find(o => isFrame(o) && o.id === photo?.erData?.frameId) || null;
}

/**
 * Pone una imagen (File, Blob, dataURL o FabricImage ya creada) dentro de un marco.
 * Reemplaza la foto anterior de ese marco. No guarda en el historial (llamá editor.commit()).
 */
export async function placeInFrame(frame, src, extra = {}) {
  const c = editor.canvas;
  if (!frame.id) frame.id = uid('fr');
  let img = src;
  if (!(src instanceof fabric.FabricImage)) img = await fabric.FabricImage.fromURL(await editor.toDataURL(src));
  const old = photoOf(frame);
  if (old && old !== img) c.remove(old);
  img.erRole = PHOTO_ROLE[frame.erRole];
  img.erData = { frameId: frame.id, zoom: 1, cx: 0.5, cy: 0.5, ...extra };
  fitPhoto(img, frameGeometry(frame));
  if (!c.getObjects().includes(img)) c.add(img);
  c.moveObjectTo(img, c.getObjects().indexOf(frame) + 1);
  return img;
}

// ---------- selector de archivos para "tocá para agregar foto" ----------
let picker = null;
export function pickImageFor(frame) {
  if (!picker) {
    picker = document.createElement('input');
    picker.type = 'file'; picker.accept = 'image/*'; picker.hidden = true;
    document.body.append(picker);
  }
  picker.onchange = async () => {
    const f = picker.files?.[0]; picker.value = '';
    if (!f) return;
    const b = editor.busy('Agregando foto…');
    try {
      let img;
      await editor.batchAsync(async () => { img = await placeInFrame(frame, f, extraFor[frame.erRole]?.(frame)); });
      editor.canvas.setActiveObject(img);
      editor.canvas.requestRenderAll();
      editor.commit();
    } catch (e) { console.error(e); editor.toast('No se pudo abrir la imagen', 'err'); }
    finally { b.done(); }
  };
  picker.click();
}

// ---------- ganchos globales sobre el lienzo (se instalan una sola vez) ----------
let hooked = false;
const extraFor = {}; // rol de marco → función(frame) que devuelve erData extra para la foto

/** Permite a cada herramienta sumar datos propios a las fotos de sus marcos. */
export function registerFrameExtra(role, fn) { extraFor[role] = fn; }

export function installFrameHooks() {
  if (hooked || !editor.canvas) return;
  hooked = true;
  const c = editor.canvas;

  // Arrastrar una foto enmarcada = mover el encuadre dentro del marco.
  c.on('object:moving', e => {
    const o = e.target;
    if (!isFramedPhoto(o) || o.group) return;
    const f = o.erData.frame;
    if (!o.__panStart) o.__panStart = { cropX: o.cropX, cropY: o.cropY };
    panPhoto(o, o.__panStart, o.left - f.x, o.top - f.y);
  });
  c.on('mouse:up', () => { for (const o of c.getObjects()) if (o.__panStart) delete o.__panStart; });

  // Si alguien movió la foto por código (flechas) o le cambió el bitmap, la volvemos a encuadrar.
  let healCommit = null;
  c.on('before:render', () => {
    for (const o of c.getObjects()) {
      if (!isFramedPhoto(o) || o.group || o.__panStart) continue;
      const f = o.erData.frame;
      const badSize = Math.abs(o.width * o.scaleX - f.w) > 0.5 || Math.abs(o.height * o.scaleY - f.h) > 0.5 || o.angle;
      if (badSize) {
        fitPhoto(o, f);
        clearTimeout(healCommit); healCommit = setTimeout(() => editor.commit(), 0);
      } else if (Math.abs(o.left - f.x) > 0.01 || Math.abs(o.top - f.y) > 0.01) {
        panPhoto(o, { cropX: o.cropX, cropY: o.cropY }, o.left - f.x, o.top - f.y);
      }
    }
  });

  // Imagen nueva (subida u "Abrir imagen") con un marco seleccionado: va adentro del marco.
  c.on('object:added', e => {
    const o = e.target, a = c.getActiveObject();
    if (!o || o.type !== 'image' || o.erRole || !isFrame(a)) return;
    Promise.resolve().then(async () => {
      if (!c.getObjects().includes(o) || !c.getObjects().includes(a)) return;
      await editor.batchAsync(() => placeInFrame(a, o, extraFor[a.erRole]?.(a)));
      c.setActiveObject(o);
      c.requestRenderAll();
      editor.commit();
    });
  });

  // Doble clic en un marco vacío: abre el selector de fotos.
  c.on('mouse:dblclick', e => {
    const t = e.target;
    if (isFrame(t) && !photoOf(t)) pickImageFor(t);
  });

  // Texto de ayuda sobre los marcos vacíos (se dibuja encima, no se guarda ni se exporta).
  c.on('after:render', ({ ctx }) => {
    if (ctx !== c.getContext()) return;
    const objs = c.getObjects();
    const filled = new Set(objs.filter(isFramedPhoto).map(o => o.erData.frameId));
    const frames = objs.filter(o => isFrame(o) && o.visible !== false && !filled.has(o.id));
    if (!frames.length) return;
    const v = c.viewportTransform;
    ctx.save();
    ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
    for (const f of frames) drawHint(ctx, f, editor.zoom);
    ctx.restore();
  });
}

const COARSE = window.matchMedia?.('(pointer: coarse)').matches;

function isLight(fill) {
  if (typeof fill !== 'string') return false;
  try { const [r, g, b, a] = new fabric.Color(fill).getSource(); return a < 0.5 ? false : (0.299 * r + 0.587 * g + 0.114 * b) > 150; }
  catch { return false; }
}

function drawHint(ctx, frame, zoom) {
  if (frame.group) return;
  const { x, y, w, h } = frameGeometry(frame);
  if (w * zoom < 40 || h * zoom < 30) return;
  const light = isLight(frame.fill);
  const ink = light ? 'rgba(40,40,52,.62)' : 'rgba(255,255,255,.92)';
  const label = frame.erRole === 'collage-cell' ? 'Tocá para agregar foto' : (COARSE ? 'Tocá dos veces para poner tu foto' : 'Doble clic para poner tu foto');
  let fs = clamp(Math.min(w, h) * 0.075, 11 / zoom, 34);
  ctx.font = `600 ${fs}px Inter, sans-serif`;
  let lines = [label];
  if (ctx.measureText(label).width > w * 0.86) {
    const words = label.split(' '), mid = Math.ceil(words.length / 2);
    lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
    const widest = Math.max(...lines.map(l => ctx.measureText(l).width));
    if (widest > w * 0.86) { fs *= (w * 0.86) / widest; ctx.font = `600 ${fs}px Inter, sans-serif`; }
  }
  const cx = x + w / 2, r = fs * 1.15;
  const total = r * 2 + fs * 0.6 + lines.length * fs * 1.25;
  let cy = y + h / 2 - total / 2 + r;
  if (!light) { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = fs * 0.4; }
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = Math.max(1.5 / zoom, fs * 0.12);
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - r * 0.45, cy); ctx.lineTo(cx + r * 0.45, cy); ctx.moveTo(cx, cy - r * 0.45); ctx.lineTo(cx, cy + r * 0.45); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let ty = cy + r + fs * 0.6 + fs * 0.62;
  for (const l of lines) { ctx.fillText(l, cx, ty); ty += fs * 1.25; }
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
}

/** Controles de "foto en marco" reutilizables por los paneles (zoom, quitar, separar). */
export function photoControls(uiRef) {
  const zoom = uiRef.slider({
    label: 'Zoom de la foto', min: 100, max: 400, step: 1, value: 100, format: v => v + '%',
    onInput: v => setPhotoZoom(current(), v / 100),
    onChange: () => editor.commit(),
  });
  const remove = uiRef.button('Quitar foto', () => {
    const p = current(); if (!p) return;
    editor.canvas.remove(p); // el núcleo guarda el paso
    editor.canvas.requestRenderAll();
  }, { block: true });
  const detach = uiRef.button('Separar del marco', () => {
    const p = current(); if (!p) return;
    p.set({ erRole: null, erData: null, hasControls: true, lockScalingX: false, lockScalingY: false, lockRotation: false, hoverCursor: null });
    p.setCoords(); editor.canvas.requestRenderAll(); editor.commit();
    editor.toast('Ahora la foto se mueve y escala libremente');
  }, { block: true });
  const box = uiRef.section('Foto en el marco', el('div', { class: 'stack' }, zoom, uiRef.hint('Arrastrá la foto para encuadrarla dentro del marco.'), el('div', { class: 'grid2' }, remove, detach)));
  const current = () => { const a = editor.getActive(); return isFramedPhoto(a) ? a : null; };
  box.refresh = () => {
    const p = current();
    box.hidden = !p;
    if (p) zoom.set(Math.round((p.erData.zoom || 1) * 100));
  };
  box.refresh();
  return box;
}

// Se instalan apenas carga el módulo (el editor ya está iniciado cuando se importan las herramientas).
installFrameHooks();
