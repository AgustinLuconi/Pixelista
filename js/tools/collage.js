// Herramienta "Collage": cuadrículas de 2 a 9 fotos que ocupan todo el diseño.
// Cada celda es un rect (erRole 'collage-cell') con su geometría y los ajustes del collage en erData.
// Las fotos (erRole 'collage-photo') se recortan para cubrir su celda; ver js/templates/photofit.js.
import { el, clamp } from '../core/util.js';
import { placeInFrame, fitPhoto, frameGeometry, photoOf, isFramedPhoto, photoControls, pickImageFor, installFrameHooks, registerFrameExtra } from '../templates/photofit.js';

const fabric = window.fabric;
const third = 1 / 3;

/** Diseños de cuadrícula: celdas como fracciones [x, y, ancho, alto] del área útil. */
const grid = (cols, rows) => {
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push([c / cols, r / rows, 1 / cols, 1 / rows]);
  return out;
};
export const LAYOUTS = [
  { id: '2h', name: '2 lado a lado', cells: grid(2, 1) },
  { id: '2v', name: '2 apiladas', cells: grid(1, 2) },
  { id: '2b', name: 'Grande y angosta', cells: [[0, 0, 2 * third, 1], [2 * third, 0, third, 1]] },
  { id: '3c', name: '3 columnas', cells: grid(3, 1) },
  { id: '3r', name: '3 filas', cells: grid(1, 3) },
  { id: '3l', name: '1 grande + 2', cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  { id: '3t', name: 'Arriba grande + 2', cells: [[0, 0, 1, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  { id: '4g', name: '2 × 2', cells: grid(2, 2) },
  { id: '4l', name: '1 grande + 3', cells: [[0, 0, 2 * third, 1], [2 * third, 0, third, third], [2 * third, third, third, third], [2 * third, 2 * third, third, third]] },
  { id: '4t', name: '1 arriba + 3', cells: [[0, 0, 1, 0.6], [0, 0.6, third, 0.4], [third, 0.6, third, 0.4], [2 * third, 0.6, third, 0.4]] },
  { id: '4m', name: 'Mosaico de 4', cells: [[0, 0, 0.6, 0.5], [0.6, 0, 0.4, 0.5], [0, 0.5, 0.4, 0.5], [0.4, 0.5, 0.6, 0.5]] },
  { id: '5a', name: '2 + 3', cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, third, 0.5], [third, 0.5, third, 0.5], [2 * third, 0.5, third, 0.5]] },
  { id: '5m', name: '1 grande + 4', cells: [[0, 0, 0.5, 1], [0.5, 0, 0.25, 0.5], [0.75, 0, 0.25, 0.5], [0.5, 0.5, 0.25, 0.5], [0.75, 0.5, 0.25, 0.5]] },
  { id: '6g', name: '3 × 2', cells: grid(3, 2) },
  { id: '6v', name: '2 × 3', cells: grid(2, 3) },
  { id: '6m', name: '1 grande + 5', cells: [[0, 0, 2 * third, 2 * third], [2 * third, 0, third, third], [2 * third, third, third, third], [0, 2 * third, third, third], [third, 2 * third, third, third], [2 * third, 2 * third, third, third]] },
  { id: '7m', name: 'Mosaico de 7', cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.25, 0.5], [0.25, 0.5, 0.25, 0.25], [0.25, 0.75, 0.25, 0.25], [0.5, 0.5, 0.25, 0.5], [0.75, 0.5, 0.25, 0.5]] },
  { id: '8g', name: '4 × 2', cells: grid(4, 2) },
  { id: '8m', name: '2 grandes + 6', cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], ...grid(3, 2).map(([x, y, w, h]) => [x, 0.5 + y / 2, w, h / 2])] },
  { id: '9g', name: '3 × 3', cells: grid(3, 3) },
  { id: '9m', name: 'Mosaico de 9', cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.25, 0.25], [0.75, 0, 0.25, 0.25], [0.5, 0.25, 0.25, 0.25], [0.75, 0.25, 0.25, 0.25], [0, 0.5, 0.25, 0.5], [0.25, 0.5, 0.25, 0.5], [0.5, 0.5, 0.5, 0.25], [0.5, 0.75, 0.5, 0.25]] },
];
const layoutById = id => LAYOUTS.find(l => l.id === id);

const SIZES = [
  ['square', 'Cuadrado', 1080, 1080],
  ['portrait', 'Vertical', 1080, 1350],
  ['story', 'Historia', 1080, 1920],
  ['landscape', 'Horizontal', 1920, 1080],
];

const CELL_FILL = '#e6e6ee';

/** Ajustes por defecto según el tamaño del diseño. */
function defaults(editor) {
  const m = Math.min(editor.width, editor.height);
  return { gap: Math.round(m * 0.015), margin: Math.round(m * 0.015), radius: 0 };
}

const cellsOf = editor => editor.canvas.getObjects().filter(o => o.erRole === 'collage-cell').sort((a, b) => a.erData.index - b.erData.index);

/** Ajustes del collage actual (o null si no hay). */
function readState(editor) {
  const cells = cellsOf(editor);
  if (!cells.length) return null;
  const d = cells[0].erData;
  return { layout: d.layout, gap: d.gap ?? 0, margin: d.margin ?? 0, radius: d.radius ?? 0 };
}

/** Geometría en px de cada celda para un diseño y ajustes dados. */
function geometry(layout, { gap, margin, radius }, W, H) {
  const iw = W - 2 * margin, ih = H - 2 * margin, e = 1e-6;
  return layout.cells.map(([fx, fy, fw, fh]) => {
    const x0 = margin + fx * iw + (fx > e ? gap / 2 : 0);
    const y0 = margin + fy * ih + (fy > e ? gap / 2 : 0);
    const x1 = margin + (fx + fw) * iw - (fx + fw < 1 - e ? gap / 2 : 0);
    const y1 = margin + (fy + fh) * ih - (fy + fh < 1 - e ? gap / 2 : 0);
    const w = Math.max(4, x1 - x0), h = Math.max(4, y1 - y0);
    return { x: x0, y: y0, w, h, r: Math.min(radius, w / 2, h / 2) };
  });
}

/**
 * Arma (o vuelve a acomodar) el collage. Conserva las fotos existentes en orden.
 * No guarda en el historial: quien llama hace editor.commit().
 */
function build(editor, st) {
  const c = editor.canvas;
  const layout = layoutById(st.layout) || LAYOUTS[7];
  const geo = geometry(layout, st, editor.width, editor.height);
  const oldCells = cellsOf(editor);
  const photos = c.getObjects().filter(o => o.erRole === 'collage-photo').sort((a, b) => (a.erData.index ?? 0) - (b.erData.index ?? 0));
  let dropped = 0;
  editor.batch(() => {
    // ¿Se puede reutilizar las celdas? (mismo diseño de cuadrícula → solo cambia la geometría)
    const reuse = oldCells.length === geo.length && oldCells.every(o => o.erData.layout === layout.id);
    const cells = reuse ? oldCells : geo.map((_, i) => new fabric.Rect({ id: 'collage-' + i }));
    if (!reuse) { oldCells.forEach(o => c.remove(o)); }
    photos.forEach(p => c.remove(p));
    cells.forEach((cell, i) => {
      const g = geo[i];
      cell.set({
        left: g.x, top: g.y, width: g.w, height: g.h, rx: g.r, ry: g.r, scaleX: 1, scaleY: 1, angle: 0,
        fill: (reuse ? cell.fill : oldCells[0]?.fill) || CELL_FILL, strokeWidth: 0, originX: 'left', originY: 'top',
        selectable: true, hasControls: false, lockMovementX: true, lockMovementY: true, lockRotation: true,
        lockScalingX: true, lockScalingY: true, hoverCursor: 'pointer', id: 'collage-' + i,
        erRole: 'collage-cell', erData: { layout: layout.id, index: i, gap: st.gap, margin: st.margin, radius: st.radius },
      });
      cell.setCoords();
    });
    if (!reuse) c.insertAt(0, ...cells);
    // Fotos: cada una a su celda (por orden); las que sobran se quitan.
    const kept = [];
    photos.forEach((p, k) => {
      const i = k;
      if (i >= cells.length) { dropped++; return; }
      p.erData = { ...p.erData, index: i, frameId: cells[i].id };
      fitPhoto(p, frameGeometry(cells[i]));
      kept.push(p);
    });
    if (kept.length) c.insertAt(cells.length, ...kept);
  });
  c.requestRenderAll();
  return dropped;
}

export default {
  id: 'collage', label: 'Collage', icon: 'collage', order: 80, title: 'Collage',

  mount(pane, editor, ui) {
    installFrameHooks();
    registerFrameExtra('collage-cell', cell => ({ index: cell.erData?.index ?? 0 }));
    injectStyle();
    let filter = 'all';
    let st = readState(editor) || { layout: null, ...defaults(editor) };

    // --- diseños ---
    const tiles = el('div', { class: 'cl-grid' });
    const drawTiles = () => {
      const ar = editor.width / editor.height;
      const vw = 100, vh = clamp(100 / ar, 50, 180);
      const cur = readState(editor)?.layout;
      tiles.replaceChildren(...LAYOUTS.filter(l => filter === 'all' || (filter === '6' ? l.cells.length >= 6 : l.cells.length === +filter)).map(l => {
        const geo = geometry(l, { gap: 4, margin: 4, radius: 2 }, vw, vh);
        const svg = `<svg viewBox="0 0 ${vw} ${vh}" aria-hidden="true">${geo.map(g => `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="2"/>`).join('')}</svg>`;
        return el('button', { class: 'cl-tile', type: 'button', title: l.name, 'aria-label': l.name, 'aria-pressed': String(cur === l.id), html: svg, onclick: () => choose(l.id) });
      }));
    };
    const choose = id => {
      st = { ...(readState(editor) || defaults(editor)), layout: id };
      const dropped = build(editor, st);
      editor.commit();
      drawTiles(); refresh();
      if (dropped) editor.toast(`${dropped === 1 ? 'Se quitó 1 foto que no entraba' : `Se quitaron ${dropped} fotos que no entraban`} (podés deshacer)`);
    };
    const counts = ui.chips([['all', 'Todos'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6+']], filter, v => { filter = v; drawTiles(); });

    // --- fotos ---
    const upload = async files => {
      let cur = readState(editor);
      if (!cur) {
        // Sin collage: elegimos una cuadrícula con la cantidad justa de fotos.
        const n = clamp(files.length, 2, 9);
        const l = LAYOUTS.find(x => x.cells.length === n) || LAYOUTS.find(x => x.cells.length >= n);
        st = { ...defaults(editor), layout: l.id };
        build(editor, st); cur = st;
      }
      const cells = cellsOf(editor);
      const a = editor.getActive();
      const startCell = a?.erRole === 'collage-cell' ? a : (a?.erRole === 'collage-photo' ? cells.find(cl => cl.id === a.erData.frameId) : null);
      const targets = [];
      if (startCell) targets.push(startCell);
      for (const cl of cells) if (targets.length < files.length && !targets.includes(cl) && !photoOf(cl)) targets.push(cl);
      if (!targets.length) { editor.toast('No quedan celdas libres. Seleccioná una celda para cambiar su foto.'); return; }
      const b = editor.busy('Agregando fotos…');
      let last = null;
      try {
        await editor.batchAsync(async () => {
          for (let i = 0; i < targets.length && i < files.length; i++) {
            b.update(i / files.length);
            last = await placeInFrame(targets[i], files[i], { index: targets[i].erData.index });
          }
        });
        if (files.length > targets.length) editor.toast(`Entraron ${targets.length} de ${files.length} fotos. Elegí un diseño con más celdas para el resto.`);
        if (last) editor.canvas.setActiveObject(last);
        editor.canvas.requestRenderAll();
        editor.commit();
      } catch (e) { console.error(e); editor.toast('No se pudo abrir alguna imagen', 'err'); }
      finally { b.done(); refresh(); drawTiles(); }
    };

    // --- ajustes ---
    const live = patch => {
      const cur = readState(editor); if (!cur) return;
      st = { ...cur, ...patch }; build(editor, st);
    };
    const gap = ui.slider({ label: 'Espaciado', min: 0, max: 80, value: st.gap, format: v => v + ' px', onInput: v => live({ gap: v }), onChange: () => editor.commit() });
    const margin = ui.slider({ label: 'Margen', min: 0, max: 160, value: st.margin, format: v => v + ' px', onInput: v => live({ margin: v }), onChange: () => editor.commit() });
    const radius = ui.slider({ label: 'Esquinas redondeadas', min: 0, max: 200, value: st.radius, format: v => v + ' px', onInput: v => live({ radius: v }), onChange: () => editor.commit() });
    const bg = ui.color({
      label: 'Color de fondo y bordes', value: toHex(editor.background) || '#ffffff',
      onInput: v => { editor.canvas.backgroundColor = v; editor.canvas.requestRenderAll(); },
      onChange: v => editor.setBackground(v),
    });
    const cellColor = ui.color({
      label: 'Color de las celdas vacías', value: CELL_FILL,
      onInput: v => { cellsOf(editor).forEach(cl => cl.set('fill', v)); editor.canvas.requestRenderAll(); },
      onChange: () => editor.commit(),
    });
    const sizeChips = ui.chips(SIZES.map(([id, t]) => [id, t]), null, id => {
      const [, , w, h] = SIZES.find(s => s[0] === id);
      editor.batch(() => {
        editor.resize(w, h);
        const cur = readState(editor);
        if (cur) build(editor, cur);
      });
      editor.commit();
      drawTiles();
    });
    sizeChips.className = 'grid2';

    const cellInfo = el('p', { class: 'hint' });
    const cellUpload = ui.fileButton('Subir foto a esta celda', files => upload(files.slice(0, 1)), { block: true });
    const cellBox = ui.section('Celda seleccionada', el('div', { class: 'stack' }, cellInfo, cellUpload));
    const photoBox = photoControls(ui);
    const settings = ui.section('Ajustes', el('div', { class: 'stack' }, gap, margin, radius, bg, cellColor));
    const emptyMsg = ui.hint('Elegí un diseño para armar el collage sobre todo el lienzo.');

    pane.append(
      cellBox, photoBox,
      ui.section('Diseños', el('div', { class: 'stack' }, counts, tiles)),
      ui.section('Fotos', el('div', { class: 'stack' },
        ui.fileButton('Subir fotos', upload, { multiple: true, primary: true }),
        ui.hint('Se ubican en las celdas libres, en orden. Tocá una celda vacía para elegir su foto.'))),
      settings,
      ui.section('Cambiar tamaño del collage', sizeChips),
      emptyMsg,
    );

    const refresh = () => {
      const wasHidden = cellBox.hidden && photoBox.hidden;
      const cur = readState(editor);
      if (cur) { gap.set(cur.gap); margin.set(cur.margin); radius.set(cur.radius); }
      settings.hidden = !cur; emptyMsg.hidden = !!cur;
      bg.set(toHex(editor.background) || '#ffffff');
      const a = editor.getActive();
      const cell = a?.erRole === 'collage-cell' ? a : null;
      cellBox.hidden = !cell;
      if (cell) cellInfo.textContent = `Celda ${cell.erData.index + 1} de ${cellsOf(editor).length}. ${photoOf(cell) ? 'Ya tiene foto.' : 'Está vacía.'}`;
      photoBox.refresh();
      if (wasHidden && !(cellBox.hidden && photoBox.hidden)) pane.parentElement?.scrollTo?.({ top: 0, behavior: 'smooth' });
    };
    this._refresh = () => { refresh(); drawTiles(); };

    // Tocar una celda vacía con la herramienta abierta abre el selector de fotos.
    editor.canvas.on('mouse:up', e => {
      const t = e.target;
      if (ui.activeTool !== 'collage' || t?.erRole !== 'collage-cell' || photoOf(t)) return;
      if (e.e?.button > 0) return;
      pickImageFor(t);
    });
    editor.on('change', () => { if (ui.activeTool === 'collage') this._refresh(); });
    editor.on('size', () => { if (ui.activeTool === 'collage') drawTiles(); });

    drawTiles(); refresh();
  },

  activate() { this._refresh?.(); },
  onSelection() { this._refresh?.(); },
};

function toHex(c) {
  if (typeof c !== 'string' || !c) return null;
  try { return '#' + new fabric.Color(c).toHex(); } catch { return null; }
}

function injectStyle() {
  if (document.getElementById('st-collage')) return;
  document.head.append(el('style', { id: 'st-collage' }, `
.cl-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.cl-tile{display:grid;place-items:center;padding:6px;border-radius:10px;border:1px solid var(--line);background:var(--panel2);aspect-ratio:1}
.cl-tile:hover{border-color:var(--accent)}
.cl-tile[aria-pressed=true]{border-color:var(--accent);background:var(--accent-soft)}
.cl-tile svg{width:100%;height:100%;max-height:100%}
.cl-tile rect{fill:var(--muted);opacity:.75}
.cl-tile[aria-pressed=true] rect{fill:var(--accent);opacity:1}
`));
}

export { isFramedPhoto };
