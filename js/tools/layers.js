// Herramienta "Capas": lista de objetos del diseño, orden, visibilidad, bloqueo, alineación y volteo.
import { el, clamp } from '../core/util.js';
import { icon } from '../core/icons.js';
import { CUSTOM_PROPS } from '../core/editor.js';

const fabric = window.fabric;

// Íconos propios (los que no están en icons.js).
const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC = {
  eye: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.9 9.9 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  unlock: svg('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>'),
  front: svg('<rect x="8" y="8" width="12" height="12" rx="2" fill="currentColor" fill-opacity=".25"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>'),
  back: svg('<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M20 8v10a2 2 0 0 1-2 2H8"/>'),
  alL: svg('<path d="M4 3v18"/><rect x="8" y="6" width="10" height="4" rx="1"/><rect x="8" y="14" width="6" height="4" rx="1"/>'),
  alC: svg('<path d="M12 3v18"/><rect x="6" y="6" width="12" height="4" rx="1"/><rect x="8" y="14" width="8" height="4" rx="1"/>'),
  alR: svg('<path d="M20 3v18"/><rect x="6" y="6" width="10" height="4" rx="1"/><rect x="10" y="14" width="6" height="4" rx="1"/>'),
  alT: svg('<path d="M3 4h18"/><rect x="6" y="8" width="4" height="10" rx="1"/><rect x="14" y="8" width="4" height="6" rx="1"/>'),
  alM: svg('<path d="M3 12h18"/><rect x="6" y="6" width="4" height="12" rx="1"/><rect x="14" y="8" width="4" height="8" rx="1"/>'),
  alB: svg('<path d="M3 20h18"/><rect x="6" y="6" width="4" height="10" rx="1"/><rect x="14" y="10" width="4" height="6" rx="1"/>'),
};

const SHAPE_NAMES = { rect: 'Rectángulo', rounded: 'Rectángulo redondeado', circle: 'Círculo', triangle: 'Triángulo', star: 'Estrella', heart: 'Corazón',
  arrow: 'Flecha', line: 'Línea', bubble: 'Globo de diálogo', hexagon: 'Hexágono', diamond: 'Rombo', cloud: 'Nube' };

/** Nombre legible de una capa. */
function layerName(o) {
  if (o.erRole === 'bg-gradient') return 'Fondo degradado';
  if (o.erRole === 'background') return 'Fondo (imagen)';
  if (o instanceof fabric.FabricText) {
    const words = String(o.text || '').trim().split(/\s+/).slice(0, 4).join(' ');
    return 'Texto: ' + (words.length > 28 ? words.slice(0, 28) + '…' : words || '(vacío)');
  }
  if (o.type === 'image') return 'Imagen';
  if (o.type === 'group') return 'Grupo';
  if (o.erData?.shape && SHAPE_NAMES[o.erData.shape]) return 'Forma: ' + SHAPE_NAMES[o.erData.shape];
  if (o.type === 'path' && !o.erData) return 'Dibujo';
  return 'Forma';
}

const isLocked = o => o.selectable === false;
const isBg = o => o.erRole === 'background' || o.erRole === 'bg-gradient';

/** true si el color es claro (para elegir el fondo de la miniatura). */
function isLight(c) {
  try { const [r, g, b, a] = new fabric.Color(c).getSource(); return a < 0.3 || (0.299 * r + 0.587 * g + 0.114 * b) > 200; } catch { return false; }
}

function setLocked(o, locked) {
  o.set({
    selectable: !locked, evented: !locked, hasControls: !locked,
    lockMovementX: locked, lockMovementY: locked, lockScalingX: locked, lockScalingY: locked, lockRotation: locked,
  });
}

/** Miniatura de un objeto como dataURL (máx. 64 px). */
function thumbOf(o) {
  try {
    const br = o.getBoundingRect();
    const m = 64 / Math.max(br.width, br.height, 1);
    const vis = o.visible; o.visible = true;
    const c = o.toCanvasElement({ multiplier: m, enableRetinaScaling: false });
    o.visible = vis;
    return c;
  } catch { return null; }
}

function injectStyle() {
  if (document.getElementById('st-layers')) return;
  document.head.append(el('style', { id: 'st-layers' }, `
    .ly-list{display:grid;gap:4px}
    .ly-row{display:flex;align-items:center;gap:8px;padding:4px 4px 4px 6px;border-radius:9px;border:1px solid var(--line);background:var(--panel2);cursor:pointer;min-height:48px}
    .ly-row:hover{border-color:#44444f}
    .ly-row[aria-selected=true]{border-color:var(--accent);background:var(--accent-soft)}
    .ly-row.off .ly-name,.ly-row.off .ly-th{opacity:.45}
    .ly-th{width:40px;height:40px;flex:none;border-radius:6px;display:grid;place-items:center;overflow:hidden;
      background-color:#fff;background-image:linear-gradient(45deg,#ddd 25%,transparent 25%),linear-gradient(-45deg,#ddd 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#ddd 75%),linear-gradient(-45deg,transparent 75%,#ddd 75%);background-size:8px 8px;background-position:0 0,0 4px,4px -4px,-4px 0}
    .ly-th canvas{max-width:100%;max-height:100%;display:block}
    .ly-th b{color:#333;font-size:18px;line-height:1}
    .ly-name{flex:1;min-width:0;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ly-row .icon-btn{width:34px;height:34px}
    .ly-row .icon-btn svg{width:18px;height:18px}
    .ly-row .icon-btn.on{color:var(--accent)}
    .ly-tools{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
    .ly-tools .btn{padding:0 6px;font-size:12px;gap:4px;min-height:40px;flex-direction:column;justify-content:center;line-height:1.1;padding:6px 2px}
    .ly-tools .btn svg{width:18px;height:18px}
    .ly-al{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}
    .ly-al .icon-btn{width:100%;border:1px solid var(--line);background:var(--panel2)}
    [data-tool=layers] [hidden]{display:none!important}
  `));
}

export default {
  id: 'layers', label: 'Capas', icon: 'layers', order: 90, title: 'Capas',

  mount(pane, editor, ui) {
    injectStyle();
    const canvas = editor.canvas;
    let picked = null; // objeto elegido (puede estar bloqueado u oculto, por eso no siempre es la selección del lienzo)
    let holdPick = false; // evita que el aviso de "selección vacía" borre la capa elegida a propósito
    const discard = () => { holdPick = true; try { canvas.discardActiveObject(); } finally { holdPick = false; } };

    const list = el('div', { class: 'ly-list', role: 'listbox', 'aria-label': 'Capas del diseño' });
    const visible = () => !pane.hidden && !pane.closest('#panel')?.classList.contains('closed');

    /** Objetos sobre los que actúan los botones. */
    const current = () => {
      const a = editor.getActive();
      if (a) return a;
      return picked && canvas.getObjects().includes(picked) ? picked : null;
    };

    const select = o => {
      picked = o;
      if (o.visible !== false && !isLocked(o)) canvas.setActiveObject(o);
      else discard();
      canvas.requestRenderAll();
      draw(); syncSel();
    };

    function draw() {
      if (!visible()) return;
      const objs = canvas.getObjects().slice().reverse();
      const active = editor.getActive();
      const sel = active?.type === 'activeselection' ? active.getObjects() : active ? [active] : picked ? [picked] : [];
      if (!objs.length) { list.replaceChildren(ui.empty('Tu diseño todavía no tiene capas. Agregá texto, formas o imágenes.')); return; }
      list.replaceChildren(...objs.map(o => {
        const th = el('div', { class: 'ly-th' });
        if (o instanceof fabric.FabricText) {
          const col = typeof o.fill === 'string' ? o.fill : '#333333';
          th.append(el('b', { style: { fontFamily: `"${o.fontFamily}", sans-serif`, color: col } }, 'T'));
          if (isLight(col)) th.style.background = '#3a3a44'; // texto claro sobre fondo oscuro para que se vea
        }
        else { const t = thumbOf(o); if (t) th.append(t); else th.append(el('b', {}, '?')); }
        const eyeBtn = el('button', { class: 'icon-btn', type: 'button', title: o.visible === false ? 'Mostrar' : 'Ocultar', 'aria-label': o.visible === false ? 'Mostrar' : 'Ocultar', html: o.visible === false ? IC.eyeOff : IC.eye,
          onclick: e => { e.stopPropagation(); toggleVisible(o); } });
        const lockBtn = el('button', { class: 'icon-btn' + (isLocked(o) ? ' on' : ''), type: 'button', title: isLocked(o) ? 'Desbloquear' : 'Bloquear', 'aria-label': isLocked(o) ? 'Desbloquear' : 'Bloquear', html: isLocked(o) ? icon('lock') : IC.unlock,
          onclick: e => { e.stopPropagation(); toggleLock(o); } });
        return el('div', { class: 'ly-row' + (o.visible === false ? ' off' : ''), role: 'option', tabindex: 0, 'aria-selected': String(sel.includes(o)),
          onclick: () => select(o), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(o); } } },
        th, el('span', { class: 'ly-name', title: layerName(o) }, layerName(o)), eyeBtn, lockBtn);
      }));
    }
    const drawSoon = (() => { let r = 0; return () => { if (r) return; r = requestAnimationFrame(() => { r = 0; draw(); }); }; })();

    // ---------- acciones ----------
    const toggleVisible = o => {
      o.set('visible', o.visible === false);
      if (o.visible === false && canvas.getActiveObjects().includes(o)) { discard(); picked = o; }
      canvas.requestRenderAll(); editor.commit(); drawSoon();
    };
    const toggleLock = o => {
      const lock = !isLocked(o);
      setLocked(o, lock);
      if (lock && canvas.getActiveObjects().includes(o)) { discard(); picked = o; }
      if (!lock && o.visible !== false) { canvas.setActiveObject(o); picked = o; }
      canvas.requestRenderAll(); editor.commit(); drawSoon(); syncSel();
      editor.toast(lock ? 'Capa bloqueada' : 'Capa desbloqueada');
    };
    const withCurrent = fn => () => {
      const o = current();
      if (!o) return editor.toast('Elegí una capa primero');
      fn(o); canvas.requestRenderAll(); editor.commit(); drawSoon(); syncSel();
    };
    /** Para cambiar el orden con una selección múltiple, se mueven sus objetos uno por uno. */
    const reorder = method => withCurrent(o => {
      const objs = o.type === 'activeselection' ? o.getObjects().slice() : [o];
      const idx = x => canvas.getObjects().indexOf(x);
      objs.sort((a, b) => method.startsWith('bring') ? idx(b) - idx(a) : idx(a) - idx(b));
      objs.forEach(x => canvas[method](x));
      // "Al fondo" deja el objeto arriba de los fondos bloqueados (imagen o degradado de fondo).
      if (method === 'sendObjectToBack') {
        const all = canvas.getObjects();
        const bgs = all.filter(x => isBg(x) && isLocked(x) && !objs.includes(x));
        bgs.slice().reverse().forEach(b => canvas.moveObjectTo(b, 0));
      }
    });

    const duplicate = async () => {
      const o = current(); if (!o) return editor.toast('Elegí una capa primero');
      if (editor.getActive()) { await editor.duplicateSelection(); return; }
      const clone = await o.clone(CUSTOM_PROPS);
      clone.set({ left: o.left + 24, top: o.top + 24 });
      editor.add(clone, { select: clone.visible !== false && !isLocked(clone) });
      picked = clone;
    };
    const remove = () => {
      const o = current(); if (!o) return editor.toast('Elegí una capa primero');
      if (editor.getActive()) editor.deleteSelection();
      else { canvas.remove(o); canvas.requestRenderAll(); }
      picked = null; syncSel();
    };

    /** Alinea con respecto al diseño completo usando la caja visible (sirve con objetos rotados). */
    const alignTo = where => withCurrent(o => {
      const br = o.getBoundingRect();
      let dx = 0, dy = 0;
      if (where === 'left') dx = -br.left;
      if (where === 'center') dx = (editor.width - br.width) / 2 - br.left;
      if (where === 'right') dx = editor.width - br.width - br.left;
      if (where === 'top') dy = -br.top;
      if (where === 'middle') dy = (editor.height - br.height) / 2 - br.top;
      if (where === 'bottom') dy = editor.height - br.height - br.top;
      o.set({ left: o.left + dx, top: o.top + dy }); o.setCoords();
      if (o.type === 'activeselection') o.getObjects().forEach(x => x.setCoords());
    });

    const tbtn = (label, ic, fn, danger) => el('button', { class: 'btn' + (danger ? ' danger' : ''), type: 'button', title: label, onclick: fn, html: ic }, label);
    const orderTools = el('div', { class: 'ly-tools' },
      tbtn('Subir', icon('up'), reorder('bringObjectForward')),
      tbtn('Bajar', icon('down'), reorder('sendObjectBackwards')),
      tbtn('Al frente', IC.front, reorder('bringObjectToFront')),
      tbtn('Al fondo', IC.back, reorder('sendObjectToBack')),
      tbtn('Voltear H', icon('flipH'), withCurrent(o => o.set('flipX', !o.flipX))),
      tbtn('Voltear V', icon('flipV'), withCurrent(o => o.set('flipY', !o.flipY))),
      tbtn('Duplicar', icon('copy'), duplicate),
      tbtn('Eliminar', icon('trash'), remove, true),
    );
    const ab = (label, ic, where) => el('button', { class: 'icon-btn', type: 'button', title: label, 'aria-label': label, html: ic, onclick: alignTo(where) });
    const alignRow = el('div', { class: 'ly-al' },
      ab('Alinear a la izquierda', IC.alL, 'left'), ab('Centrar horizontalmente', IC.alC, 'center'), ab('Alinear a la derecha', IC.alR, 'right'),
      ab('Alinear arriba', IC.alT, 'top'), ab('Centrar verticalmente', IC.alM, 'middle'), ab('Alinear abajo', IC.alB, 'bottom'));

    const opacity = ui.slider({ label: 'Opacidad', min: 0, max: 100, value: 100, format: v => v + '%',
      onInput: v => { const o = current(); if (o) { o.set('opacity', v / 100); canvas.requestRenderAll(); } },
      onChange: () => { if (current()) { editor.commit(); drawSoon(); } } });

    const selName = el('p', { class: 'hint' });
    const selBox = el('div', { class: 'ly-sel stack' }, selName, orderTools,
      el('div', { class: 'field' }, el('span', {}, 'Alinear al diseño'), alignRow), opacity);
    const noSel = ui.hint('Tocá una capa de la lista o un objeto del lienzo para ordenarlo, alinearlo o voltearlo.');

    function syncSel() {
      const o = current();
      selBox.hidden = !o; noSel.hidden = !!o;
      if (!o) return;
      selName.textContent = o.type === 'activeselection' ? `${o.getObjects().length} capas seleccionadas` : layerName(o) + (isLocked(o) ? ' (bloqueada)' : '');
      opacity.set(Math.round((o.opacity ?? 1) * 100));
    }

    pane.append(
      ui.section('Capas (de arriba hacia abajo)', list),
      ui.section('Capa elegida', noSel, selBox),
    );

    this._refresh = () => { draw(); syncSel(); };
    editor.on('change', () => { if (picked && !canvas.getObjects().includes(picked)) picked = null; drawSoon(); syncSel(); });
    editor.on('selection', ({ target }) => {
      if (target) picked = target.type === 'activeselection' ? null : target;
      else if (!holdPick) picked = null;
      drawSoon(); syncSel();
    });
    draw(); syncSel();
  },

  activate() { this._refresh?.(); },
};
