// Herramienta "Borrador mágico": pintás encima de lo que querés sacar y se rellena con el fondo.
// Los trazos son temporales: no se guardan en el diseño ni en el historial.
import { el } from '../core/util.js';
import { inpaint } from '../ai/inpaint.js';

const STROKE = 'rgba(255,79,123,0.55)';

const state = {
  editor: null,
  open: false,
  target: null,      // imagen sobre la que se marca
  strokes: [],       // trazos (fabric.Path) temporales
  size: 40,          // tamaño del pincel en píxeles de pantalla
  brush: null,
  running: false,
  els: {},
};

function injectStyles() {
  if (document.getElementById('st-eraser')) return;
  const s = document.createElement('style'); s.id = 'st-eraser';
  s.textContent = `
    .er-status{display:flex;align-items:center;gap:8px;font-size:13px;line-height:1.35;padding:10px 12px;border-radius:10px;background:rgba(255,79,123,.08);border:1px solid rgba(255,79,123,.25)}
    .er-status.off{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.1);opacity:.85}
    .er-dot{width:10px;height:10px;border-radius:50%;flex:none;background:#ff4f7b;box-shadow:0 0 0 3px rgba(255,79,123,.25)}
    .er-status.off .er-dot{background:#888;box-shadow:none}
    .er-count{font-size:12px;opacity:.75}
    .er-preview{display:flex;align-items:center;justify-content:center;height:64px}
    .er-preview i{display:block;border-radius:50%;background:${STROKE}}
  `;
  document.head.append(s);
}

// ---------- pincel ----------
function brushWidth() { return Math.max(1, state.size / (state.editor.zoom || 1)); }

function enableDrawing() {
  const { editor } = state; const c = editor.canvas, f = editor.fabric;
  if (!state.brush) {
    state.brush = new f.PencilBrush(c);
    state.brush.color = STROKE;
    state.brush.strokeLineCap = 'round';
    state.brush.strokeLineJoin = 'round';
  }
  state.brush.width = brushWidth();
  c.freeDrawingBrush = state.brush;
  c.discardActiveObject();
  c.isDrawingMode = true;
  c.requestRenderAll();
}

function disableDrawing() {
  const c = state.editor?.canvas; if (!c) return;
  if (c.freeDrawingBrush === state.brush) c.isDrawingMode = false;
}

function ours() { return state.open && state.editor.canvas.freeDrawingBrush === state.brush && state.editor.canvas.isDrawingMode; }

function clearStrokes() {
  const c = state.editor.canvas;
  const list = state.strokes; state.strokes = [];
  for (const p of list) if (c.getObjects().includes(p)) c.remove(p);
  c.requestRenderAll();
  refresh();
}

function undoStroke() {
  const p = state.strokes.pop(); if (!p) return;
  state.editor.canvas.remove(p); state.editor.canvas.requestRenderAll(); refresh();
}

// ---------- máscara en coordenadas de la imagen ----------
/** Dibuja un trazo (fabric.Path) en un contexto ya transformado. */
function tracePath(g, p) {
  const ox = p.pathOffset.x, oy = p.pathOffset.y;
  g.beginPath();
  for (const s of p.path) {
    switch (s[0]) {
      case 'M': g.moveTo(s[1] - ox, s[2] - oy); break;
      case 'L': g.lineTo(s[1] - ox, s[2] - oy); break;
      case 'Q': g.quadraticCurveTo(s[1] - ox, s[2] - oy, s[3] - ox, s[4] - oy); break;
      case 'C': g.bezierCurveTo(s[1] - ox, s[2] - oy, s[3] - ox, s[4] - oy, s[5] - ox, s[6] - oy); break;
      case 'Z': case 'z': g.closePath(); break;
    }
  }
}

/** Arma la máscara (blanco = borrar) del tamaño del bitmap original de la imagen. */
function buildMask(img, W, H) {
  const f = state.editor.fabric, u = f.util;
  const m = document.createElement('canvas'); m.width = W; m.height = H;
  const g = m.getContext('2d');
  // diseño → espacio del objeto (centro en 0,0) → píxeles del bitmap (con recorte)
  const inv = u.invertTransform(img.calcTransformMatrix());
  const toBitmap = [1, 0, 0, 1, (img.cropX || 0) + img.width / 2, (img.cropY || 0) + img.height / 2];
  for (const p of state.strokes) {
    const M = u.multiplyTransformMatrices(toBitmap, u.multiplyTransformMatrices(inv, p.calcTransformMatrix()));
    g.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]);
    g.strokeStyle = '#ffffff'; g.lineWidth = p.strokeWidth; g.lineCap = 'round'; g.lineJoin = 'round';
    tracePath(g, p); g.stroke();
    // un punto suelto (clic sin arrastrar) también cuenta
    if (p.path.length <= 2) { g.fillStyle = '#fff'; g.beginPath(); g.arc(p.path[0][1] - p.pathOffset.x, p.path[0][2] - p.pathOffset.y, p.strokeWidth / 2, 0, Math.PI * 2); g.fill(); }
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  return m;
}

// ---------- borrar ----------
async function run() {
  const { editor } = state;
  const img = state.target;
  if (state.running) return;
  if (!img || !editor.canvas.getObjects().includes(img)) { editor.toast('Seleccioná una imagen primero', 'err'); return; }
  if (!state.strokes.length) { editor.toast('Pintá encima de lo que querés borrar'); return; }
  state.running = true;
  const b = editor.busy('Borrando lo marcado…');
  try {
    const src = editor.getImageCanvas(img);
    const mask = buildMask(img, src.width, src.height);
    const t0 = performance.now();
    let out = await inpaint(src, mask, { onProgress: f => b.update(f) });
    const ms = Math.round(performance.now() - t0);
    // Si la imagen está recortada, se conserva solo la parte visible (replaceImageElement no guarda el recorte).
    const cx = img.cropX || 0, cy = img.cropY || 0, cw = Math.round(img.width), ch = Math.round(img.height);
    if (cx || cy || cw !== src.width || ch !== src.height) {
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      c.getContext('2d').drawImage(out, cx, cy, cw, ch, 0, 0, cw, ch);
      out = c;
    }
    // Primero se quitan los trazos (no van al historial) y después se cambia el bitmap (eso sí se guarda).
    clearStrokes();
    await editor.replaceImageElement(img, out);
    state.lastMs = ms;
    editor.toast('Listo, se borró lo marcado', 'ok');
  } catch (e) {
    console.error(e);
    editor.toast(e?.message?.startsWith('No hay') ? e.message : 'No se pudo borrar. Probá con una marca más chica.', 'err');
  } finally {
    b.done();
    state.running = false;
    refresh();
  }
}

// ---------- panel ----------
function refresh() {
  const { els, editor } = state; if (!els.status) return;
  const img = state.target && editor.canvas.getObjects().includes(state.target) ? state.target : null;
  const drawing = !!img && editor.canvas.isDrawingMode && editor.canvas.freeDrawingBrush === state.brush;
  els.status.className = 'er-status' + (drawing ? '' : ' off');
  els.statusText.textContent = !img
    ? 'Seleccioná una imagen del diseño para empezar.'
    : drawing ? 'Pincel activo: pintá encima de lo que querés borrar.' : 'Pincel en pausa.';
  const n = state.strokes.length;
  els.count.textContent = n ? (n === 1 ? '1 trazo marcado' : `${n} trazos marcados`) : 'Sin marcas todavía';
  els.runBtn.disabled = !img || !n || state.running;
  els.clearBtn.disabled = !n;
  els.undoBtn.disabled = !n;
  els.otherBtn.disabled = !img;
  els.preview.style.width = els.preview.style.height = Math.min(60, state.size) + 'px';
}

function setTarget(img) {
  if (state.target !== img) { if (state.strokes.length) clearStrokes(); state.target = img; }
  if (img && state.open) enableDrawing(); else disableDrawing();
  refresh();
}

export default {
  id: 'eraser', label: 'Borrador', icon: 'eraser', order: 60, title: 'Borrador mágico',

  mount(pane, editor, ui) {
    state.editor = editor;
    injectStyles();
    const c = editor.canvas;

    // Los trazos del pincel no entran al diseño ni al historial.
    c.on('before:path:created', ({ path }) => {
      if (!ours()) return;
      path.excludeFromHistory = true;
      path.set({ excludeFromExport: true, selectable: false, evented: false, hoverCursor: 'crosshair' });
    });
    c.on('path:created', ({ path }) => {
      if (!path?.excludeFromHistory || !ours()) return;
      state.strokes.push(path); refresh();
    });
    editor.on('zoom', () => { if (state.brush) state.brush.width = brushWidth(); });
    // Deshacer/rehacer o un diseño nuevo recrean los objetos: se sueltan las referencias viejas.
    editor.on('change', ({ reason }) => {
      if (reason === 'commit') return;
      state.strokes = [];
      const stillThere = state.target && c.getObjects().includes(state.target);
      if (!stillThere) state.target = state.open ? editor.getActiveImage() : null;
      if (state.open && state.target) enableDrawing(); else if (state.open) disableDrawing();
      refresh();
    });

    const status = el('div', { class: 'er-status off' }, el('span', { class: 'er-dot' }), el('span', {}));
    const preview = el('i');
    const size = ui.slider({
      label: 'Tamaño del pincel', min: 6, max: 160, step: 1, value: state.size, format: v => v + ' px',
      onInput: v => { state.size = v; if (state.brush) state.brush.width = brushWidth(); refresh(); },
    });
    const runBtn = ui.button('Borrar lo marcado', run, { primary: true, block: true, icon: 'sparkle' });
    const clearBtn = ui.button('Limpiar marcas', clearStrokes, { block: true, icon: 'trash' });
    const undoBtn = ui.button('Quitar último trazo', undoStroke, { block: true, icon: 'undo' });
    const otherBtn = ui.button('Elegir otra imagen', () => {
      clearStrokes(); state.target = null; disableDrawing(); refresh();
      editor.toast('Tocá la imagen que querés retocar');
    }, { block: true });
    const count = el('span', { class: 'er-count' });

    state.els = { status, statusText: status.lastChild, preview, runBtn, clearBtn, undoBtn, otherBtn, count };

    pane.append(
      ui.section(null, status),
      ui.section('Pincel', size, el('div', { class: 'er-preview' }, preview)),
      ui.section('Marcas', el('div', { class: 'stack' }, count, runBtn, undoBtn, clearBtn)),
      ui.section('Consejos',
        ui.hint('Cubrí todo el objeto y un poquito del borde. Si queda algo, marcalo de nuevo y volvé a borrar.'),
        ui.hint('Funciona mejor sobre fondos con textura o lisos: pasto, cielo, pared, arena, agua. Podés deshacer con Ctrl+Z.'),
        otherBtn),
    );
    refresh();
  },

  activate(editor) {
    state.open = true;
    setTarget(editor.getActiveImage() || (state.target && editor.canvas.getObjects().includes(state.target) ? state.target : null));
  },

  deactivate(editor) {
    state.open = false;
    clearStrokes();
    disableDrawing();
    editor.canvas.requestRenderAll();
  },

  onSelection(target, editor) {
    if (!state.open) return;
    if (target && target.type === 'image') setTarget(target);
  },
};
