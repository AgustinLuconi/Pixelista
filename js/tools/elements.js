// Herramienta "Formas": figuras básicas, colores rápidos y fondo del diseño (color, transparente o degradado).
import { el, clamp } from '../core/util.js';

const fabric = window.fabric;

// Figuras dibujadas en una caja de 100 × 100 (o menos de alto). svg: vista previa del panel.
const SHAPES = [
  { id: 'rect', name: 'Rectángulo', svg: '<rect x="10" y="22" width="80" height="56"/>' },
  { id: 'rounded', name: 'Rectángulo redondeado', svg: '<rect x="10" y="22" width="80" height="56" rx="14"/>' },
  { id: 'circle', name: 'Círculo', svg: '<circle cx="50" cy="50" r="38"/>' },
  { id: 'triangle', name: 'Triángulo', svg: '<polygon points="50,12 90,86 10,86"/>' },
  { id: 'star', name: 'Estrella', points: starPoints(5, 50, 20) },
  { id: 'heart', name: 'Corazón', d: 'M50 88 C22 70 4 52 4 31 C4 15 16 4 30 4 C40 4 47 10 50 18 C53 10 60 4 70 4 C84 4 96 15 96 31 C96 52 78 70 50 88 Z' },
  { id: 'arrow', name: 'Flecha', points: [[0, 32], [58, 32], [58, 12], [100, 50], [58, 88], [58, 68], [0, 68]] },
  { id: 'line', name: 'Línea', svg: '<line x1="10" y1="50" x2="90" y2="50" stroke-width="8" stroke-linecap="round" fill="none"/>' },
  { id: 'bubble', name: 'Globo de diálogo', d: 'M14 4 H86 Q98 4 98 16 V58 Q98 70 86 70 H44 L24 92 L28 70 H14 Q2 70 2 58 V16 Q2 4 14 4 Z' },
  { id: 'hexagon', name: 'Hexágono', points: polyPoints(6, 50) },
  { id: 'diamond', name: 'Rombo', points: [[50, 0], [100, 50], [50, 100], [0, 50]] },
  { id: 'cloud', name: 'Nube', d: 'M26 78 C10 78 2 68 2 57 C2 45 12 37 24 38 C25 24 37 14 51 14 C63 14 73 22 76 33 C89 33 98 43 98 56 C98 68 89 78 76 78 Z' },
];

function starPoints(n, R, r) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n, rad = i % 2 ? r : R;
    pts.push([50 + rad * Math.cos(a), 50 + rad * Math.sin(a)]);
  }
  return pts;
}
function polyPoints(n, R) {
  return Array.from({ length: n }, (_, i) => { const a = (i * 2 * Math.PI) / n; return [50 + R * Math.cos(a), 50 + R * Math.sin(a)]; });
}

const QUICK = ['#ff4f7b', '#ff8a3d', '#ffd23f', '#3ddc97', '#00b4d8', '#4361ee', '#8338ec', '#111111', '#6c757d', '#ffffff', '#f1e3d3', '#2b2d42'];

const GRADIENTS = [
  ['Atardecer', ['#ff7e5f', '#feb47b'], 135],
  ['Océano', ['#2193b0', '#6dd5ed'], 180],
  ['Uva', ['#8e2de2', '#4a00e0'], 135],
  ['Menta', ['#43e97b', '#38f9d7'], 135],
  ['Fuego', ['#f12711', '#f5af19'], 90],
  ['Noche', ['#0f2027', '#2c5364'], 180],
  ['Rosa', ['#ff9a9e', '#fecfef'], 135],
  ['Durazno', ['#ffecd2', '#fcb69f'], 180],
  ['Neón', ['#fc466b', '#3f5efb'], 90],
];

const SHAPE_TYPES = ['rect', 'circle', 'triangle', 'polygon', 'polyline', 'path', 'line', 'ellipse'];
const isShape = o => !!o && SHAPE_TYPES.includes(o.type) && o.erRole !== 'bg-gradient';
const scaleOf = editor => clamp(Math.sqrt(editor.width * editor.height), 200, 6000);

function toHex(c, fallback = '#000000') {
  if (!c || typeof c !== 'string') return fallback;
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
  try { const col = new fabric.Color(c); return col.getAlpha() === 0 ? fallback : '#' + col.toHex().slice(0, 6).toLowerCase(); } catch { return fallback; }
}
const isNoFill = c => !c || c === 'transparent' || (typeof c === 'string' && (() => { try { return new fabric.Color(c).getAlpha() === 0; } catch { return false; } })());

/** Crea el objeto Fabric de una figura con el tamaño base indicado. */
function makeShape(def, size, color) {
  const common = { fill: color, stroke: null, strokeWidth: 0, strokeUniform: true, strokeLineJoin: 'round', erData: { shape: def.id } };
  switch (def.id) {
    case 'rect': return new fabric.Rect({ ...common, width: size, height: size * 0.7 });
    case 'rounded': return new fabric.Rect({ ...common, width: size, height: size * 0.7, rx: size * 0.12, ry: size * 0.12 });
    case 'circle': return new fabric.Circle({ ...common, radius: size / 2 });
    case 'triangle': return new fabric.Triangle({ ...common, width: size, height: size * 0.9 });
    case 'line': return new fabric.Line([0, 0, size * 1.2, 0], { ...common, fill: null, stroke: color, strokeWidth: Math.max(2, Math.round(size * 0.04)), strokeLineCap: 'round' });
    default: {
      const k = size / 100;
      const obj = def.points
        ? new fabric.Polygon(def.points.map(([x, y]) => ({ x, y })), common)
        : new fabric.Path(def.d, common);
      obj.set({ scaleX: k, scaleY: k });
      return obj;
    }
  }
}

function previewSvg(def) {
  let inner = def.svg;
  if (!inner && def.points) inner = `<polygon points="${def.points.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}"/>`;
  if (!inner && def.d) inner = `<path d="${def.d}"/>`;
  return `<svg viewBox="-6 -6 112 112" fill="currentColor" stroke="currentColor" stroke-width="0">${inner}</svg>`;
}

function injectStyle() {
  if (document.getElementById('st-elements')) return;
  document.head.append(el('style', { id: 'st-elements' }, `
    .el-shapes .tile{color:var(--ink);padding:14px}
    .el-shapes .tile svg{width:100%;height:100%;object-fit:contain}
    .el-swatches{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
    .el-sw{aspect-ratio:1;border-radius:8px;border:1px solid var(--line);padding:0;cursor:pointer}
    .el-sw[aria-pressed=true]{outline:2px solid var(--accent);outline-offset:1px}
    .el-grads{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
    .el-grads .tile{aspect-ratio:3/2}
    [data-tool=elements] [hidden]{display:none!important}
    .el-check{display:flex;align-items:center;gap:8px;font-size:13px}
    .el-check input{width:18px;height:18px;accent-color:var(--accent)}
    .el-transp{background-image:linear-gradient(45deg,#bbb 25%,transparent 25%),linear-gradient(-45deg,#bbb 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#bbb 75%),linear-gradient(-45deg,transparent 75%,#bbb 75%);background-size:10px 10px;background-position:0 0,0 5px,5px -5px,-5px 0;background-color:#fff}
  `));
}

export default {
  id: 'elements', label: 'Formas', icon: 'shapes', order: 30, title: 'Formas y fondo',

  mount(pane, editor, ui) {
    injectStyle();
    const canvas = editor.canvas;
    let current = QUICK[0]; // color para las próximas figuras

    // --- Figuras ---
    const shapes = el('div', { class: 'grid4 el-shapes' }, SHAPES.map(def => el('button', {
      class: 'tile', type: 'button', title: def.name, 'aria-label': def.name, html: previewSvg(def),
      onclick: () => {
        const obj = makeShape(def, scaleOf(editor) * 0.3, current);
        editor.add(obj, { center: true, select: true });
      },
    })));

    // --- Colores rápidos ---
    const swatches = el('div', { class: 'el-swatches' }, QUICK.map(c => el('button', {
      class: 'el-sw', type: 'button', title: c, 'aria-label': `Color ${c}`, style: { background: c },
      onclick: () => {
        current = c; markSwatch();
        if (targets.length) { targets.forEach(o => (o.type === 'line' ? o.set('stroke', c) : o.set('fill', c))); render(); editor.commit(); sync(); }
      },
    })));
    const markSwatch = () => { for (const b of swatches.children) b.setAttribute('aria-pressed', String(b.title === current)); };
    markSwatch();

    // --- Controles de la figura seleccionada ---
    let targets = [];
    let syncing = false;
    const render = () => { targets.forEach(o => { o.dirty = true; o.setCoords(); }); canvas.requestRenderAll(); };
    const setAll = (fn, commit = false) => { if (!targets.length || syncing) return; targets.forEach(fn); render(); if (commit) editor.commit(); };
    const commit = () => editor.commit();

    const noFill = el('input', { type: 'checkbox' });
    const fill = ui.color({ label: 'Relleno', value: current, onInput: v => { noFill.checked = false; setAll(o => o.type !== 'line' && o.set('fill', v)); }, onChange: commit });
    noFill.onchange = () => setAll(o => o.type !== 'line' && o.set('fill', noFill.checked ? 'rgba(0,0,0,0)' : fill.input.value), true);
    const fillBox = el('div', { class: 'stack' }, fill, el('label', { class: 'el-check' }, noFill, el('span', {}, 'Sin relleno')));

    const stroke = ui.color({ label: 'Color del borde', value: '#111111', onInput: v => setAll(o => o.set('stroke', v)), onChange: commit });
    const strokeW = ui.slider({ label: 'Grosor del borde', min: 0, max: 60, step: 1, value: 0, format: v => v + ' px',
      onInput: v => setAll(o => {
        if (o.type === 'line') o.set('strokeWidth', Math.max(1, v));
        else o.set({ strokeWidth: v, stroke: v > 0 ? (o.stroke || stroke.input.value) : o.stroke, strokeUniform: true });
      }), onChange: commit });

    const radius = ui.slider({ label: 'Redondeo de esquinas', min: 0, max: 300, step: 1, value: 0, format: v => v + ' px',
      onInput: v => setAll(o => { if (o.type === 'rect') o.set({ rx: v / (o.scaleX || 1), ry: v / (o.scaleY || 1) }); }), onChange: commit });

    const opacity = ui.slider({ label: 'Opacidad', min: 0, max: 100, value: 100, format: v => v + '%',
      onInput: v => setAll(o => o.set('opacity', v / 100)), onChange: commit });

    const ctrl = el('div', { class: 'el-ctrl stack' }, fillBox, el('div', { class: 'grid2' }, stroke, strokeW), radius, opacity);
    const noSel = ui.hint('Seleccioná una figura para cambiar su relleno, borde y opacidad. Los colores rápidos se aplican a la figura seleccionada.');

    function sync() {
      const o = targets[0];
      ctrl.hidden = !o; noSel.hidden = !!o;
      if (!o) return;
      syncing = true;
      try {
        const line = targets.every(t => t.type === 'line');
        fillBox.hidden = line;
        if (!line) { noFill.checked = isNoFill(o.fill); fill.set(toHex(o.fill, current)); }
        stroke.set(toHex(o.stroke, '#111111'));
        strokeW.set(o.stroke ? Math.round(o.strokeWidth || 0) : 0);
        const rect = targets.find(t => t.type === 'rect');
        radius.hidden = !rect;
        if (rect) {
          const w = rect.getScaledWidth(), h = rect.getScaledHeight();
          radius.input.max = Math.round(Math.min(w, h) / 2);
          radius.set(Math.round((rect.rx || 0) * (rect.scaleX || 1)));
        }
        opacity.set(Math.round((o.opacity ?? 1) * 100));
      } finally { syncing = false; }
    }

    this._update = target => {
      if (isShape(target)) targets = [target];
      else if (target?.type === 'activeselection') targets = target.getObjects().filter(isShape);
      else targets = [];
      sync();
      // Con una figura elegida, sus controles van primero.
      if (targets.length && pane.firstChild !== selSec) { pane.prepend(selSec); pane.parentElement?.scrollTo?.({ top: 0 }); }
      if (!targets.length && selSec.previousSibling !== colorsSec) colorsSec.after(selSec);
    };

    // --- Fondo del diseño ---
    const findGrad = () => canvas.getObjects().find(o => o.erRole === 'bg-gradient');
    const removeGrad = () => { const g = findGrad(); if (g) editor.batch(() => canvas.remove(g)); };

    const bgColor = ui.color({ label: 'Color de fondo', value: toHex(editor.background, '#ffffff'),
      onInput: v => { removeGrad(); canvas.backgroundColor = v; canvas.requestRenderAll(); },
      onChange: v => { removeGrad(); editor.setBackground(v); } });
    const transpBtn = ui.button('Fondo transparente', () => { removeGrad(); editor.setBackground(null); editor.toast('Fondo transparente (se nota al exportar en PNG)'); }, { block: true });
    transpBtn.prepend(el('span', { class: 'el-transp', style: { width: '18px', height: '18px', borderRadius: '4px', display: 'inline-block' } }));

    const bgQuick = el('div', { class: 'el-swatches' }, QUICK.map(c => el('button', {
      class: 'el-sw', type: 'button', title: c, 'aria-label': `Fondo ${c}`, style: { background: c },
      onclick: () => { removeGrad(); editor.setBackground(c); bgColor.set(c); },
    })));

    /** Pone un rectángulo con degradado que cubre todo el diseño, bloqueado y al fondo. */
    const setGradient = (i) => {
      const [name, stops, angle] = GRADIENTS[i];
      // Ángulo como en CSS: 0° hacia arriba, 90° hacia la derecha, 180° hacia abajo.
      const a = angle * Math.PI / 180;
      const cx = 0.5, cy = 0.5, dx = Math.sin(a) / 2, dy = -Math.cos(a) / 2;
      const gradient = new fabric.Gradient({
        type: 'linear', gradientUnits: 'percentage',
        coords: { x1: cx - dx, y1: cy - dy, x2: cx + dx, y2: cy + dy },
        colorStops: stops.map((color, k) => ({ offset: k / (stops.length - 1), color })),
      });
      editor.batch(() => {
        const old = findGrad(); if (old) canvas.remove(old);
        const rect = new fabric.Rect({
          left: 0, top: 0, width: editor.width, height: editor.height, fill: gradient, strokeWidth: 0,
          selectable: false, evented: false, hasControls: false, lockMovementX: true, lockMovementY: true,
          lockScalingX: true, lockScalingY: true, lockRotation: true, erRole: 'bg-gradient', erData: { gradient: name },
        });
        canvas.add(rect);
        canvas.sendObjectToBack(rect);
      });
      canvas.requestRenderAll();
      editor.commit();
    };
    const grads = el('div', { class: 'el-grads' }, GRADIENTS.map(([name, stops, angle], i) => el('button', {
      class: 'tile', type: 'button', title: `Degradado ${name}`,
      style: { background: `linear-gradient(${angle}deg, ${stops.join(', ')})` },
      onclick: () => setGradient(i),
    }, el('span', { class: 'cap' }, name))));

    // Si cambia el tamaño del diseño, el degradado de fondo lo sigue cubriendo.
    editor.on('size', ({ width, height }) => {
      const g = findGrad(); if (!g) return;
      g.set({ left: 0, top: 0, width, height, scaleX: 1, scaleY: 1, angle: 0 }); g.setCoords();
    });

    const shapesSec = ui.section('Figuras', shapes);
    const colorsSec = ui.section('Colores rápidos', swatches);
    const selSec = ui.section('Figura seleccionada', noSel, ctrl);
    pane.append(
      shapesSec, colorsSec, selSec,
      ui.section('Fondo del diseño', el('div', { class: 'stack' }, bgColor, bgQuick, transpBtn,
        el('div', { class: 'field' }, el('span', {}, 'Degradados'), grads))),
    );

    editor.on('selection', ({ target }) => this._update(target));
    editor.on('change', () => {
      this._update(editor.getActive());
      if (!findGrad() && editor.background) bgColor.set(toHex(editor.background, '#ffffff'));
    });
    this._update(editor.getActive());
  },

  activate(editor) { this._update?.(editor.getActive()); },
  onSelection(target) { this._update?.(target); },
};
