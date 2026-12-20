// Herramienta "Diseños": tamaños listos, plantillas originales y marcos para fotos.
import { el, nextFrame, uid } from '../core/util.js';
import { SIZE_PRESETS } from '../core/presets.js';
import { TEMPLATES, CATEGORIES, EXTRA_SIZES } from '../templates/library.js';
import { installFrameHooks, isFrame, photoOf, photoControls, placeInFrame } from '../templates/photofit.js';

const fabric = window.fabric;
const thumbs = new Map(); // id de plantilla → dataURL de la miniatura
const loadedFonts = new Set();

/** Carga las fuentes que usa una lista de objetos y limpia la caché de medidas de Fabric. */
async function ensureFonts(objects) {
  const specs = new Set();
  const walk = o => {
    if (o.type === 'textbox' || o.type === 'i-text' || o.type === 'text') specs.add(`${o.fontStyle === 'italic' ? 'italic ' : ''}${o.fontWeight} 40px "${o.fontFamily}"`);
    o._objects?.forEach(walk);
  };
  objects.forEach(walk);
  const pending = [...specs].filter(s => !loadedFonts.has(s));
  if (!pending.length) return false;
  await Promise.all(pending.map(s => document.fonts.load(s).catch(() => null)));
  pending.forEach(s => loadedFonts.add(s));
  fabric.cache.clearFontCache();
  return true;
}

/** Construye una plantilla con las fuentes ya cargadas (si faltaban, la vuelve a construir). */
async function buildTemplate(tpl) {
  let data = tpl.build();
  if (await ensureFonts(data.objects)) data = tpl.build();
  return data;
}

/** Dibuja la miniatura de una plantilla en un lienzo aparte. */
async function renderThumb(tpl) {
  if (thumbs.has(tpl.id)) return thumbs.get(tpl.id);
  const data = await buildTemplate(tpl);
  const el = document.createElement('canvas');
  const sc = new fabric.StaticCanvas(el, { width: data.width, height: data.height, enableRetinaScaling: false, renderOnAddRemove: false, backgroundColor: data.background || '#ffffff' });
  data.objects.forEach(o => sc.add(o));
  // Los huecos para fotos se ven con un ícono de imagen para que se entienda que van fotos.
  for (const o of data.objects.filter(x => x.erRole === 'image-slot')) {
    const s = Math.min(o.width, o.height) * 0.3;
    const ico = new fabric.Path('M2 5h20v14H2z M5 16l5-6 4 4 3-3 4 5', {
      left: o.left + o.width / 2, top: o.top + o.height / 2, originX: 'center', originY: 'center',
      fill: '', stroke: 'rgba(255,255,255,0.85)', strokeWidth: 1.4, strokeLineJoin: 'round', scaleX: s / 24, scaleY: s / 24,
    });
    sc.insertAt(sc.getObjects().indexOf(o) + 1, ico);
  }
  sc.renderAll();
  const mult = Math.min(1, 360 / Math.max(data.width, data.height));
  const url = sc.toDataURL({ format: 'jpeg', quality: 0.85, multiplier: mult });
  sc.dispose();
  thumbs.set(tpl.id, url);
  return url;
}

export default {
  id: 'templates', label: 'Diseños', icon: 'templates', order: 10, title: 'Diseños y portadas',

  mount(pane, editor, ui) {
    installFrameHooks();
    injectStyle();
    let cat = 'all';

    // --- aplicar una plantilla ---
    const apply = async tpl => {
      const b = editor.busy('Armando la plantilla…');
      try {
        const data = await buildTemplate(tpl);
        const c = editor.canvas;
        editor.batch(() => {
          c.discardActiveObject();
          c.remove(...c.getObjects());
          editor.resize(data.width, data.height);
          c.backgroundColor = data.background || '#ffffff';
          c.add(...data.objects);
        });
        editor.fit();
        c.requestRenderAll();
        editor.commit();
        editor.toast(data.objects.some(o => o.erRole === 'image-slot')
          ? 'Listo. Hacé doble clic (o tocá dos veces) en un marco para poner tu foto.' : 'Listo. Tocá un texto para editarlo.', 'ok');
      } catch (e) { console.error(e); editor.toast('No se pudo aplicar la plantilla', 'err'); }
      finally { b.done(); }
    };
    const askApply = tpl => {
      if (!editor.canvas.getObjects().length) return apply(tpl);
      ui.dialog('¿Reemplazar el diseño?', ui.hint('La plantilla reemplaza lo que tenés en el lienzo. Si te arrepentís, podés deshacer con Ctrl+Z.'), [
        { label: 'Cancelar', onClick: close => close() },
        { label: 'Usar plantilla', primary: true, onClick: close => { close(); apply(tpl); } },
      ]);
    };

    // --- galería de plantillas ---
    const gallery = el('div', { class: 'tp-grid' });
    const drawGallery = () => {
      const list = TEMPLATES.filter(t => cat === 'all' || t.cat === cat);
      gallery.replaceChildren(...list.map(t => {
        const img = el('img', { alt: '', src: thumbs.get(t.id) || '' });
        if (!thumbs.has(t.id)) img.hidden = true;
        const btn = el('button', { class: 'tp-tile', type: 'button', title: `Usar plantilla: ${t.name}`, 'data-id': t.id, onclick: () => askApply(t) },
          el('span', { class: 'tp-img' }, img, thumbs.has(t.id) ? null : el('i', { class: 'tp-wait' })), el('span', { class: 'tp-cap' }, t.name));
        return btn;
      }));
      renderMissing(list);
    };
    let rendering = false;
    const renderMissing = async list => {
      if (rendering) return; rendering = true;
      try {
        for (const t of list) {
          if (thumbs.has(t.id)) continue;
          try { await renderThumb(t); } catch (e) { console.error(e); continue; }
          const tile = gallery.querySelector(`[data-id="${t.id}"]`);
          if (tile) { const im = tile.querySelector('img'); im.src = thumbs.get(t.id); im.hidden = false; tile.querySelector('.tp-wait')?.remove(); }
          await nextFrame();
        }
      } finally { rendering = false; }
      if (TEMPLATES.some(t => (cat === 'all' || t.cat === cat) && !thumbs.has(t.id))) renderMissing(TEMPLATES.filter(t => cat === 'all' || t.cat === cat));
    };
    const catChips = ui.chips(CATEGORIES, cat, v => { cat = v; drawGallery(); });
    catChips.classList.add('tp-chips');

    // --- tamaños ---
    const sizes = [...SIZE_PRESETS, ...EXTRA_SIZES];
    const sizeGrid = el('div', { class: 'grid2' }, sizes.map(p => el('button', {
      class: 'preset', type: 'button', title: `${p.name}: ${p.w} × ${p.h} px`, onclick: () => askSize(p),
    }, el('b', {}, p.name), el('small', {}, `${p.w} × ${p.h} px`))));
    const askSize = p => {
      if (!editor.canvas.getObjects().length) { editor.resize(p.w, p.h); editor.toast(`Tamaño: ${p.name}`); return; }
      ui.dialog(p.name, el('div', { class: 'stack' },
        el('p', { class: 'hint' }, `${p.w} × ${p.h} px. ¿Querés empezar un diseño en blanco o adaptar el que tenés?`)), [
        { label: 'Cancelar', onClick: close => close() },
        { label: 'Adaptar el actual', onClick: close => { close(); editor.resize(p.w, p.h, { scaleContent: true }); } },
        { label: 'Empezar en blanco', primary: true, onClick: close => { close(); editor.newDesign(p.w, p.h, '#ffffff'); } },
      ]);
    };

    // --- marcos para fotos ---
    const addFrame = round => {
      const s = Math.round(Math.min(editor.width, editor.height) * 0.5);
      const f = new fabric.Rect({
        left: (editor.width - s) / 2, top: (editor.height - s) / 2, width: s, height: s, rx: round ? s / 2 : 0, ry: round ? s / 2 : 0,
        fill: '#d9dce3', strokeWidth: 0, id: uid('slot'), erRole: 'image-slot', erData: { slot: true }, lockRotation: true,
      });
      f.setControlVisible('mtr', false);
      editor.add(f);
    };
    const frameInfo = ui.hint('');
    const frameUpload = ui.fileButton('Poner foto en este marco', async files => {
      const f = editor.getActive(); if (!isFrame(f)) return;
      const b = editor.busy('Agregando foto…');
      try {
        let img; await editor.batchAsync(async () => { img = await placeInFrame(f, files[0]); });
        editor.canvas.setActiveObject(img); editor.canvas.requestRenderAll(); editor.commit();
      } catch (e) { console.error(e); editor.toast('No se pudo abrir la imagen', 'err'); }
      finally { b.done(); refresh(); }
    }, { primary: true });
    const frameBox = ui.section('Marco seleccionado', el('div', { class: 'stack' }, frameInfo, frameUpload));
    const photoBox = photoControls(ui);

    pane.append(
      frameBox, photoBox,
      ui.section('Plantillas', el('div', { class: 'stack' }, catChips, gallery)),
      ui.section('Tamaños', sizeGrid),
      ui.section('Marcos para fotos', el('div', { class: 'grid2' },
        ui.button('Marco cuadrado', () => addFrame(false)), ui.button('Marco redondo', () => addFrame(true))),
        ui.hint('Hacé doble clic en un marco (o seleccionalo y subí una imagen) para poner tu foto adentro.')),
    );

    const refresh = () => {
      const wasHidden = frameBox.hidden && photoBox.hidden;
      const a = editor.getActive();
      const frame = isFrame(a) && a.erRole === 'image-slot' ? a : null;
      frameBox.hidden = !frame;
      if (frame) frameInfo.textContent = photoOf(frame) ? 'Este marco ya tiene foto: subí otra para reemplazarla.' : 'Subí una foto y se acomoda sola dentro del marco.';
      photoBox.refresh();
      // Si aparecen los controles del marco o la foto, los mostramos arriba del panel.
      if (wasHidden && !(frameBox.hidden && photoBox.hidden)) pane.parentElement?.scrollTo?.({ top: 0, behavior: 'smooth' });
    };
    this._refresh = refresh;
    drawGallery(); refresh();
  },

  activate() { this._refresh?.(); },
  onSelection() { this._refresh?.(); },
};

function injectStyle() {
  if (document.getElementById('st-templates')) return;
  document.head.append(el('style', { id: 'st-templates' }, `
.tp-chips{gap:6px}.tp-chips>*{flex:0 0 auto}
.tp-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:start}
.tp-tile{display:grid;gap:6px;padding:0;border:0;background:none;text-align:left;color:var(--ink);cursor:pointer}
.tp-img{display:grid;place-items:center;aspect-ratio:4/3;border-radius:10px;border:1px solid var(--line);background:var(--panel2);overflow:hidden}
.tp-tile:hover .tp-img,.tp-tile:focus-visible .tp-img{border-color:var(--accent)}
.tp-img img{display:block;max-width:100%;max-height:100%;object-fit:contain;box-shadow:0 2px 8px rgba(0,0,0,.35)}
.tp-cap{font-size:12px;font-weight:600;color:var(--muted)}
.tp-wait{width:20px;height:20px;border-radius:50%;border:2px solid var(--line);border-top-color:var(--accent);animation:spin .8s linear infinite}
`));
}
