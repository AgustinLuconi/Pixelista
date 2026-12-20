// Herramienta "Quitar fondo": recorta el sujeto de una foto con IA (U²-Net, en el dispositivo),
// permite ajustar el borde, retocar a pincel, poner un fondo nuevo y volver al original.
import { el, uid, loadImage, debounce } from '../core/util.js';
import { getMask, refineMask, applyMask, blurImage, isModelReady } from '../ai/segment.js';

const WORK = 1024;        // lado máximo de la máscara de trabajo (el modelo ve 320 px, así que alcanza)
const FILL_ROLE = 'bg-remove-fill';
const DEFAULT_REFINE = { feather: 1, expand: 0, threshold: 0 };
const DEFAULT_FILL = { mode: 'none', color: '#ffffff', blur: 24 };

/** Caché por recorte (clave = erData.bgKey): fuente original, máscara cruda y trazos de pincel. */
const cache = new Map();

const STYLE = `
.bgr-hide{display:none!important}
.bgr-big{min-height:48px;font-size:15px}
.bgr-status{font-size:12px;color:var(--muted,#9a9aa5);margin:0}
.bgr-on{outline:2px solid #ff4f7b;outline-offset:1px}
`;

function injectStyle() {
  if (document.getElementById('st-bg-remove')) return;
  document.head.append(el('style', { id: 'st-bg-remove' }, STYLE));
}

const isCut = img => !!(img?.erData?.bgKey && img.erData.originalSrc);

function makeCanvas(w, h) {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c;
}

function workSize(w, h) {
  const s = Math.min(1, WORK / Math.max(w, h));
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
}

function scaledCopy(src, w, h) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, w, h);
  return c;
}

/** Bitmap visible de la imagen sin filtros (si está recortada con cropX/cropY, solo esa parte). */
function sourceCanvas(editor, img) {
  const full = editor.getImageCanvas(img);
  const w = Math.round(img.width), h = Math.round(img.height);
  const cx = Math.round(img.cropX || 0), cy = Math.round(img.cropY || 0);
  if (!cx && !cy && w === full.width && h === full.height) return { canvas: full, cropped: false };
  const c = makeCanvas(w, h);
  c.getContext('2d').drawImage(full, cx, cy, w, h, 0, 0, w, h);
  return { canvas: c, cropped: true };
}

export default {
  id: 'bg-remove', label: 'Quitar fondo', icon: 'cutout', order: 50, title: 'Quitar fondo',

  mount(pane, editor, ui) {
    injectStyle();
    const fabric = editor.fabric;
    const self = this;
    let target = null;      // imagen sobre la que trabaja el panel
    let working = false;    // hay un cálculo en curso
    let brush = null;       // { key, mode } cuando el pincel está activo
    let brushMode = 'restore';
    let brushSize = 40;

    const findByKey = key => editor.canvas.getObjects().find(o => o.type === 'image' && o.erData?.bgKey === key) || null;
    const findFill = key => editor.canvas.getObjects().find(o => o.erRole === FILL_ROLE && o.erData?.forKey === key) || null;

    // ---------- núcleo: preparar caché y recomponer ----------

    /** Asegura que haya fuente y máscara en caché (tras recargar la página hay que recalcular). */
    async function ensureCache(img, progress) {
      const key = img.erData.bgKey;
      let c = cache.get(key);
      if (c) return c;
      const el0 = await loadImage(img.erData.originalSrc);
      const src = scaledCopy(el0, el0.naturalWidth, el0.naturalHeight);
      const mask = await getMask(src, { onProgress: progress });
      const [ww, wh] = workSize(src.width, src.height);
      c = { src, mask: scaledCopy(mask, ww, wh), strokes: [] };
      cache.set(key, c);
      return c;
    }

    /** Máscara final = máscara refinada + trazos de pincel (solo los que siguen vigentes en el historial). */
    function finalMask(c, data) {
      const m = refineMask(c.mask, { ...DEFAULT_REFINE, ...data.refine, threshold: (data.refine?.threshold ?? 0) / 100 });
      const n = Math.min(c.strokes.length, data.edits || 0);
      if (n) {
        const g = m.getContext('2d');
        g.lineCap = 'round'; g.lineJoin = 'round';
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

    /** Vuelve a recortar la imagen con los ajustes guardados en erData (sin volver a correr el modelo). */
    async function recompose(img, { commit = true } = {}) {
      const b = isModelReady() && cache.has(img.erData.bgKey) ? null : editor.busy('Preparando…');
      try {
        const c = await ensureCache(img, (f, t) => b?.update(f, t));
        const out = applyMask(c.src, finalMask(c, img.erData));
        await editor.batchAsync(async () => {
          await editor.replaceImageElement(img, out);
          await syncFill(img, c);
        });
        if (commit) editor.commit();
      } finally { b?.done(); }
    }

    /** Crea, actualiza o quita el objeto de fondo que va detrás del sujeto. */
    async function syncFill(img, c) {
      const key = img.erData.bgKey;
      const fill = { ...DEFAULT_FILL, ...img.erData.fill };
      const old = findFill(key);
      if (old) editor.canvas.remove(old);
      if (fill.mode === 'none') return;
      const geo = {
        left: img.left, top: img.top, angle: img.angle, originX: img.originX, originY: img.originY,
        flipX: img.flipX, flipY: img.flipY, skewX: img.skewX, skewY: img.skewY,
      };
      const W = img.width * img.scaleX, H = img.height * img.scaleY;
      let obj;
      if (fill.mode === 'color') {
        obj = new fabric.Rect({ ...geo, width: img.width, height: img.height, scaleX: img.scaleX, scaleY: img.scaleY, fill: fill.color, strokeWidth: 0 });
      } else {
        const small = blurImage(c.src, fill.blur);
        obj = await fabric.FabricImage.fromURL(small.toDataURL('image/jpeg', 0.9));
        obj.set({ ...geo, scaleX: W / obj.width, scaleY: H / obj.height });
      }
      obj.set({ erRole: FILL_ROLE, erData: { forKey: key } });
      const idx = editor.canvas.getObjects().indexOf(img);
      editor.canvas.insertAt(Math.max(0, idx), obj);
      obj.setCoords();
      editor.canvas.requestRenderAll();
    }

    // ---------- acciones ----------

    async function cut() {
      const img = editor.getActiveImage();
      if (!img) return editor.toast('Seleccioná una imagen');
      if (working) return;
      working = true;
      const first = !isModelReady();
      const b = editor.busy(first ? 'Descargando el modelo de IA (solo la primera vez)…' : 'Quitando el fondo…');
      const t0 = performance.now();
      try {
        const { canvas: src, cropped } = sourceCanvas(editor, img);
        const originalSrc = cropped ? src.toDataURL('image/png') : img.getSrc();
        const mask = await getMask(src, { onProgress: (f, t) => b.update(f, t) });
        const [ww, wh] = workSize(src.width, src.height);
        const key = uid('bg');
        cache.set(key, { src, mask: scaledCopy(mask, ww, wh), strokes: [] });
        img.erData = { ...(img.erData || {}), bgKey: key, originalSrc, refine: { ...DEFAULT_REFINE }, edits: 0, fill: { ...DEFAULT_FILL } };
        b.update(1, 'Recortando…');
        await recompose(img);
        editor.canvas.setActiveObject(img);
        editor.canvas.requestRenderAll();
        console.info(`[bg-remove] listo en ${Math.round(performance.now() - t0)} ms`);
        editor.toast('¡Fondo quitado!', 'ok');
      } catch (e) {
        console.error(e);
        editor.toast(e?.message || 'No se pudo quitar el fondo', 'err');
      } finally { b.done(); working = false; refresh(); }
    }

    async function restore() {
      const img = target && isCut(target) ? target : null;
      if (!img) return;
      stopBrush();
      const { bgKey, originalSrc, refine, edits, fill, ...rest } = img.erData;
      try {
        await editor.batchAsync(async () => {
          const f = findFill(bgKey); if (f) editor.canvas.remove(f);
          img.erData = Object.keys(rest).length ? rest : undefined;
          await editor.replaceImageElement(img, originalSrc);
        });
        editor.commit();
        editor.toast('Imagen original restaurada', 'ok');
      } catch (e) { console.error(e); editor.toast('No se pudo restaurar la imagen', 'err'); }
      refresh();
    }

    /** Guarda un ajuste en erData y recompone. */
    async function setOption(group, patch) {
      const img = target && isCut(target) ? target : null;
      if (!img || working) return;
      working = true;
      try {
        img.erData = { ...img.erData, [group]: { ...(group === 'fill' ? DEFAULT_FILL : DEFAULT_REFINE), ...img.erData[group], ...patch } };
        if (group === 'fill') {
          const c = await ensureCache(img);
          await editor.batchAsync(() => syncFill(img, c));
          editor.commit();
        } else await recompose(img);
      } catch (e) { console.error(e); editor.toast(e?.message || 'No se pudo aplicar el ajuste', 'err'); }
      finally { working = false; refresh(); }
    }

    // ---------- pincel de retoque ----------

    function onBeforePath(e) { if (brush && e.path) e.path.excludeFromHistory = true; }

    async function onPath(e) {
      const path = e.path;
      if (!brush || !path) return;
      editor.canvas.remove(path);
      const img = findByKey(brush.key);
      if (!img) { stopBrush(); return; }
      try {
        const c = await ensureCache(img);
        // Escena → píxeles de la máscara de trabajo: escala · centro · inversa de la transformación de la imagen
        const inv = fabric.util.invertTransform(img.calcTransformMatrix());
        const k = c.mask.width / img.width;
        const m = fabric.util.multiplyTransformMatrices([k, 0, 0, k, (img.width / 2) * k, (img.height / 2) * k], inv);
        const p2d = new Path2D();
        for (const cmd of path.path) {
          const [t, ...a] = cmd;
          if (t === 'M') p2d.moveTo(a[0], a[1]);
          else if (t === 'L') p2d.lineTo(a[0], a[1]);
          else if (t === 'Q') p2d.quadraticCurveTo(a[0], a[1], a[2], a[3]);
          else if (t === 'C') p2d.bezierCurveTo(a[0], a[1], a[2], a[3], a[4], a[5]);
        }
        const n = img.erData.edits || 0;
        c.strokes.length = n; // descarta trazos deshechos
        c.strokes.push({ path: p2d, m, width: path.strokeWidth, mode: brush.mode });
        img.erData = { ...img.erData, edits: n + 1 };
        await recompose(img);
      } catch (err) { console.error(err); editor.toast('No se pudo aplicar el pincel', 'err'); }
    }

    function applyBrushStyle() {
      const br = editor.canvas.freeDrawingBrush;
      if (!br) return;
      br.width = brushSize;
      br.color = brushMode === 'restore' ? 'rgba(61,220,151,.55)' : 'rgba(255,79,123,.55)';
    }

    function startBrush() {
      const img = target && isCut(target) ? target : null;
      if (!img) return;
      brush = { key: img.erData.bgKey, mode: brushMode };
      const cv = editor.canvas;
      cv.discardActiveObject();
      cv.freeDrawingBrush = new fabric.PencilBrush(cv);
      applyBrushStyle();
      cv.isDrawingMode = true;
      cv.on('before:path:created', onBeforePath);
      cv.on('path:created', onPath);
      cv.requestRenderAll();
      refresh();
    }

    function stopBrush() {
      const cv = editor.canvas;
      if (brush) {
        cv.off('before:path:created', onBeforePath);
        cv.off('path:created', onPath);
        cv.isDrawingMode = false;
        const img = findByKey(brush.key);
        brush = null;
        if (img) cv.setActiveObject(img);
        cv.requestRenderAll();
      }
      refresh();
    }
    self._stopBrush = stopBrush;

    // ---------- interfaz ----------

    const empty = ui.empty('Seleccioná una foto del diseño para quitarle el fondo.');
    const cutBtn = ui.button('Quitar fondo', cut, { primary: true, block: true, icon: 'cutout' });
    cutBtn.classList.add('bgr-big');
    const status = el('p', { class: 'bgr-status' });

    const feather = ui.slider({ label: 'Suavizar borde', min: 0, max: 20, step: 1, value: DEFAULT_REFINE.feather, onChange: v => setOption('refine', { feather: v }) });
    const expand = ui.slider({ label: 'Ajustar borde', min: -15, max: 15, step: 1, value: 0, format: v => (v > 0 ? '+' : '') + v, onChange: v => setOption('refine', { expand: v }) });
    const threshold = ui.slider({ label: 'Umbral', min: 0, max: 90, step: 5, value: 0, format: v => (v ? v + '%' : 'Auto'), onChange: v => setOption('refine', { threshold: v }) });

    const modeChips = ui.chips([['restore', 'Recuperar'], ['erase', 'Borrar']], brushMode, v => {
      brushMode = v; if (brush) brush.mode = v; applyBrushStyle();
    });
    const size = ui.slider({ label: 'Tamaño del pincel', min: 5, max: 150, step: 1, value: brushSize, onInput: v => { brushSize = v; applyBrushStyle(); } });
    const brushBtn = ui.button('Usar pincel', () => (brush ? stopBrush() : startBrush()), { block: true, icon: 'brush' });

    const fillChips = ui.chips([['none', 'Transparente'], ['color', 'Color'], ['blur', 'Desenfocado']], 'none', v => setOption('fill', { mode: v }));
    const fillColor = ui.color({ label: 'Color de fondo', value: DEFAULT_FILL.color, onChange: v => setOption('fill', { color: v }) });
    const fillBlur = ui.slider({ label: 'Desenfoque', min: 4, max: 80, step: 2, value: DEFAULT_FILL.blur, onChange: v => setOption('fill', { blur: v }) });

    const restoreBtn = ui.button('Restaurar original', restore, { block: true, icon: 'undo' });

    const secCut = ui.section(null, empty, cutBtn, status,
      ui.hint('Funciona mejor con personas, animales y productos. La foto nunca sale de tu dispositivo: la IA corre en tu navegador.'));
    const secEdge = ui.section('Borde', el('div', { class: 'stack' }, feather, expand, threshold));
    const secBrush = ui.section('Retoque manual', el('div', { class: 'stack' }, modeChips, size, brushBtn,
      ui.hint('Pintá sobre la foto: "Recuperar" devuelve partes que se borraron y "Borrar" quita restos de fondo.')));
    const secFill = ui.section('Fondo', el('div', { class: 'stack' }, fillChips, fillColor, fillBlur));
    const secRestore = ui.section(null, restoreBtn);
    pane.append(secCut, secEdge, secBrush, secFill, secRestore);

    function refresh() {
      const img = editor.getActiveImage() || (brush ? findByKey(brush.key) : null);
      target = img;
      const cutDone = isCut(img);
      empty.classList.toggle('bgr-hide', !!img);
      cutBtn.classList.toggle('bgr-hide', !img || cutDone);
      cutBtn.disabled = working;
      status.textContent = cutDone ? 'Fondo quitado. Ajustá el borde o elegí un fondo nuevo.' : (img && !isModelReady() ? 'La primera vez se descarga el modelo de IA (unos 4,5 MB).' : '');
      status.classList.toggle('bgr-hide', !img);
      for (const s of [secEdge, secBrush, secFill, secRestore]) s.classList.toggle('bgr-hide', !cutDone);
      if (cutDone) {
        const r = { ...DEFAULT_REFINE, ...img.erData.refine };
        feather.set(r.feather); expand.set(r.expand); threshold.set(r.threshold);
        const f = { ...DEFAULT_FILL, ...img.erData.fill };
        fillChips.set(f.mode); fillColor.set(f.color); fillBlur.set(f.blur);
        fillColor.classList.toggle('bgr-hide', f.mode !== 'color');
        fillBlur.classList.toggle('bgr-hide', f.mode !== 'blur');
      }
      brushBtn.lastChild.textContent = brush ? 'Terminar retoque' : 'Usar pincel';
      brushBtn.classList.toggle('bgr-on', !!brush);
    }
    self._refresh = refresh;

    // Mantener el panel al día si cambia el historial (deshacer/rehacer recrea los objetos)
    editor.on('history', debounce(() => { if (ui.activeTool === 'bg-remove') refresh(); }, 50));
    refresh();
  },

  activate() { this._refresh?.(); },
  deactivate() { this._stopBrush?.(); },
  onSelection() { this._refresh?.(); },
};
