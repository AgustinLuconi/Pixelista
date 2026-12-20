// Arranque de Pixelista: barra superior, diálogos de Nuevo y Exportar, atajos, autoguardado y herramientas.
import { editor } from './core/editor.js';
import { ui, initUI } from './core/ui.js';
import { el, $, debounce } from './core/util.js';
import { icon } from './core/icons.js';
import { SIZE_PRESETS } from './core/presets.js';
import { saveDesign, loadDesign } from './core/storage.js';

// Cada herramienta vive en su propio archivo; si una falla, el resto sigue funcionando.
const TOOL_FILES = ['templates', 'text', 'elements', 'uploads', 'filters', 'bg-remove', 'eraser', 'stickers', 'collage', 'layers'];

async function boot() {
  editor.init($('#c'), $('#stage'));
  initUI(editor);
  wireTopbar();
  wireShortcuts();
  wireDropAndPaste();

  const saved = await loadDesign();
  if (saved?.width) {
    try { await editor.load(saved); } catch (e) { console.error(e); editor.newDesign(1080, 1080); }
  } else editor.newDesign(1080, 1080);

  editor.on('change', debounce(() => saveDesign(editor.serialize()), 1200));

  const loaded = await Promise.allSettled(TOOL_FILES.map(f => import(`./tools/${f}.js`)));
  loaded.forEach((r, i) => {
    if (r.status === 'fulfilled' && r.value?.default) ui.registerTool(r.value.default);
    else console.warn('Herramienta no cargada:', TOOL_FILES[i], r.reason);
  });
  const first = ui.tools()[0];
  if (first && window.innerWidth > 720) ui.open(first.id);
  else $('#panel').classList.add('closed');
}

function wireTopbar() {
  $('#btn-undo').innerHTML = icon('undo');
  $('#btn-redo').innerHTML = icon('redo');
  $('#btn-zoom-in').innerHTML = icon('zoomIn');
  $('#btn-zoom-out').innerHTML = icon('zoomOut');
  $('#btn-undo').onclick = () => editor.undo();
  $('#btn-redo').onclick = () => editor.redo();
  $('#btn-zoom-in').onclick = () => { editor.autoFit = false; editor.setZoom(editor.zoom * 1.25); };
  $('#btn-zoom-out').onclick = () => { editor.autoFit = false; editor.setZoom(editor.zoom / 1.25); };
  $('#zoom-label').onclick = () => editor.fit();
  editor.on('zoom', ({ zoom }) => { $('#zoom-label').textContent = Math.round(zoom * 100) + '%'; });
  editor.on('size', ({ width, height }) => { $('#sizebadge').textContent = `${width} × ${height} px`; });
  editor.on('history', ({ canUndo, canRedo }) => { $('#btn-undo').disabled = !canUndo; $('#btn-redo').disabled = !canRedo; });
  $('#btn-new').onclick = openNewDialog;
  $('#btn-export').onclick = openExportDialog;
  $('#file-open').onchange = async e => {
    const files = [...e.target.files]; e.target.value = '';
    await openImages(files);
  };
}

/** Abre imágenes: si el diseño está vacío, la primera define el tamaño del diseño. */
export async function openImages(files) {
  const imgs = files.filter(f => f.type.startsWith('image/'));
  if (!imgs.length) return;
  const b = editor.busy('Abriendo imagen…');
  try {
    if (!editor.canvas.getObjects().length) {
      const url = await editor.toDataURL(imgs[0]);
      const i = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
      editor.newDesign(i.naturalWidth, i.naturalHeight, null);
      await editor.addImage(url, { fit: 'none', props: { left: 0, top: 0 } });
      for (const f of imgs.slice(1)) await editor.addImage(f);
    } else {
      for (const f of imgs) await editor.addImage(f);
    }
  } catch (e) { console.error(e); editor.toast('No se pudo abrir la imagen', 'err'); }
  finally { b.done(); }
}

function openNewDialog() {
  let pick = SIZE_PRESETS[0];
  let bg = '#ffffff';
  const w = el('input', { type: 'number', min: 16, max: 8000, value: pick.w, 'aria-label': 'Ancho' });
  const h = el('input', { type: 'number', min: 16, max: 8000, value: pick.h, 'aria-label': 'Alto' });
  const grid = el('div', { class: 'grid2' });
  const mark = () => { for (const b of grid.children) b.setAttribute('aria-pressed', String(b.dataset.id === pick?.id)); };
  for (const p of SIZE_PRESETS) {
    grid.append(el('button', { class: 'preset', type: 'button', 'data-id': p.id, onclick: () => { pick = p; w.value = p.w; h.value = p.h; mark(); } },
      el('b', {}, p.name), el('small', {}, `${p.w} × ${p.h} px`)));
  }
  const custom = () => { pick = null; mark(); };
  w.oninput = custom; h.oninput = custom;
  mark();
  const bgChips = ui.chips([['#ffffff', 'Blanco'], ['', 'Transparente'], ['#111111', 'Negro']], bg, v => { bg = v; });
  const body = el('div', { class: 'stack' },
    grid,
    el('div', { class: 'grid2' }, el('label', { class: 'field' }, el('span', {}, 'Ancho (px)'), w), el('label', { class: 'field' }, el('span', {}, 'Alto (px)'), h)),
    el('div', { class: 'field' }, el('span', {}, 'Fondo'), bgChips),
    ui.hint('El diseño actual se reemplaza. Podés deshacer con Ctrl+Z solo dentro del nuevo diseño.'),
  );
  ui.dialog('Nuevo diseño', body, [
    { label: 'Cancelar', onClick: c => c() },
    { label: 'Crear', primary: true, onClick: c => {
      const W = Math.max(16, Math.min(8000, +w.value || 1080)), H = Math.max(16, Math.min(8000, +h.value || 1080));
      editor.newDesign(W, H, bg || null); c();
    } },
  ]);
}

function openExportDialog() {
  let format = 'png', mult = 1, quality = 0.92, transparent = !editor.background;
  const name = el('input', { type: 'text', value: 'pixelista-diseño' });
  const sizeInfo = el('small', { class: 'hint' });
  const updateInfo = () => { sizeInfo.textContent = `Tamaño final: ${Math.round(editor.width * mult)} × ${Math.round(editor.height * mult)} px`; };
  updateInfo();
  const q = ui.slider({ label: 'Calidad', min: 50, max: 100, value: 92, format: v => v + '%', onInput: v => (quality = v / 100) });
  const qWrap = el('div', { hidden: true }, q);
  const tChk = el('input', { type: 'checkbox', checked: transparent });
  tChk.onchange = () => (transparent = tChk.checked);
  const tWrap = el('label', { class: 'row', style: { gap: '8px', flex: 'none' } }, tChk, el('span', {}, 'Fondo transparente'));
  const body = el('div', { class: 'stack' },
    el('div', { class: 'field' }, el('span', {}, 'Formato'), ui.chips([['png', 'PNG'], ['jpeg', 'JPG'], ['webp', 'WebP']], format, v => {
      format = v; qWrap.hidden = v === 'png'; tWrap.hidden = v === 'jpeg';
    })),
    qWrap,
    el('div', { class: 'field' }, el('span', {}, 'Tamaño'), ui.chips([['0.5', '0,5×'], ['1', '1× (original)'], ['2', '2×']], '1', v => { mult = +v; updateInfo(); })),
    sizeInfo,
    tWrap,
    el('label', { class: 'field' }, el('span', {}, 'Nombre del archivo'), name),
  );
  ui.dialog('Exportar', body, [
    { label: 'Cancelar', onClick: c => c() },
    { label: 'Descargar', primary: true, onClick: async c => {
      const b = editor.busy('Preparando archivo…');
      try {
        const bg = editor.canvas.backgroundColor;
        if (transparent && format !== 'jpeg') editor.canvas.backgroundColor = '';
        const blob = await editor.exportBlob({ format, quality, multiplier: mult });
        editor.canvas.backgroundColor = bg; editor.canvas.requestRenderAll();
        b.done(); c();
        const ext = format === 'jpeg' ? 'jpg' : format;
        const fname = (name.value.trim() || 'pixelista-diseño').replace(/[\\/:*?"<>|]+/g, '-') + '.' + ext;
        await editor.save(blob, fname);
      } catch (e) { console.error(e); b.done(); editor.toast('No se pudo exportar', 'err'); }
    } },
  ]);
}

function wireShortcuts() {
  addEventListener('keydown', e => {
    const t = e.target;
    const typing = t.closest?.('input,textarea,select,[contenteditable]') || editor.getActive()?.isEditing;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? editor.redo() : editor.undo(); return; }
    if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); editor.redo(); return; }
    if (typing) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { if (editor.getActive()) { e.preventDefault(); editor.deleteSelection(); } return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); editor.duplicateSelection(); return; }
    const a = editor.getActive();
    if (a && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const s = e.shiftKey ? 10 : 1;
      if (e.key === 'ArrowLeft') a.left -= s; if (e.key === 'ArrowRight') a.left += s;
      if (e.key === 'ArrowUp') a.top -= s; if (e.key === 'ArrowDown') a.top += s;
      a.setCoords(); editor.canvas.requestRenderAll(); commitSoon();
    }
  });
}
const commitSoon = debounce(() => editor.commit(), 400);

function wireDropAndPaste() {
  const st = $('#stage');
  st.addEventListener('dragover', e => { e.preventDefault(); });
  st.addEventListener('drop', e => { e.preventDefault(); openImages([...(e.dataTransfer?.files || [])]); });
  addEventListener('paste', e => {
    if (e.target.closest?.('input,textarea')) return;
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) { e.preventDefault(); openImages(files); }
  });
}

boot();
