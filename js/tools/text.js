// Herramienta "Texto": agregar títulos y párrafos, estilos listos y controles del texto seleccionado.
import { el, clamp } from '../core/util.js';

const fabric = window.fabric;

/** Familias cargadas en index.html (Google Fonts). La primera de cada par es el nombre real. */
const FONTS = ['Inter', 'Outfit', 'Montserrat', 'Poppins', 'Bebas Neue', 'Anton', 'Oswald', 'Playfair Display',
  'Roboto Slab', 'Lobster', 'Pacifico', 'Permanent Marker', 'Caveat', 'Bangers', 'Righteous'];

const FALLBACK = ', system-ui, sans-serif';
const isText = o => !!o && o instanceof fabric.FabricText;
const baseFamily = f => String(f || 'Inter').split(',')[0].replace(/["']/g, '').trim();

// ---------- carga de fuentes ----------
const fontState = new Map(); // familia -> Promise<boolean>
let warnedFont = false;

/** Espera a que la fuente esté disponible (máx. 3,5 s). Devuelve true si cargó. */
function ensureFont(family, weight = 'normal', style = 'normal') {
  family = baseFamily(family);
  const key = `${family}|${weight}|${style}`;
  if (!fontState.has(key)) {
    const spec = `${style} ${weight} 48px "${family}"`;
    const p = (async () => {
      if (!document.fonts?.load) return false;
      try {
        await Promise.race([document.fonts.load(spec, 'AaÁñ'), new Promise(r => setTimeout(r, 3500))]);
      } catch { /* sin red o fuente inexistente */ }
      try { return document.fonts.check(spec, 'AaÁñ') && [...document.fonts].some(f => f.family.replace(/["']/g, '') === family && f.status === 'loaded'); }
      catch { return false; }
    })();
    fontState.set(key, p);
  }
  return fontState.get(key);
}

/** Recalcula medidas de los textos (después de que llega una fuente nueva). */
function refreshTexts(editor, family) {
  try { family ? fabric.cache.clearFontCache(family) : fabric.cache.clearFontCache(); } catch { /* nada */ }
  for (const o of allTexts(editor)) {
    if (family && baseFamily(o.fontFamily) !== family) continue;
    o.initDimensions(); o.setCoords(); o.dirty = true;
  }
  editor.canvas.requestRenderAll();
}

function allTexts(editor) {
  const out = [];
  const walk = list => list.forEach(o => { if (isText(o)) out.push(o); else if (o._objects) walk(o._objects); });
  walk(editor.canvas.getObjects());
  return out;
}

async function applyFont(editor, objs, family) {
  const warn = !(await Promise.all(objs.map(o => ensureFont(family, o.fontWeight, o.fontStyle)))).every(Boolean);
  if (warn && !warnedFont) { warnedFont = true; editor.toast('No se pudo cargar esa fuente; se muestra una parecida.', 'err'); }
  objs.forEach(o => { o.set('fontFamily', family); o.removeStyle?.('fontFamily'); });
  refreshTexts(editor, family);
}

// ---------- estilos listos ----------
// Cada estilo: texto de ejemplo, propiedades (k = factor de tamaño respecto de la escala del diseño) y CSS de la vista previa.
const PRESETS = [
  { name: 'Impacto', text: 'IMPACTO', k: 0.11, props: { fontFamily: 'Anton', fill: '#ffffff', stroke: '#111111', sw: 0.07, charSpacing: 20 },
    css: 'font-family:Anton;color:#fff;-webkit-text-stroke:1.4px #111;paint-order:stroke fill;font-size:22px;letter-spacing:.02em', bg: '#ffcf33' },
  { name: 'Neón', text: 'Neón', k: 0.1, props: { fontFamily: 'Righteous', fill: '#fff1fc', shadow: { color: '#ff2fd6', blur: 0.35, x: 0, y: 0 } },
    css: 'font-family:Righteous;color:#fff1fc;text-shadow:0 0 6px #ff2fd6,0 0 12px #ff2fd6;font-size:22px', bg: '#17112b' },
  { name: 'A mano', text: 'Escrito a mano', k: 0.075, props: { fontFamily: 'Caveat', fontWeight: 'bold', fill: '#2b2b2b' },
    css: 'font-family:Caveat;font-weight:700;color:#2b2b2b;font-size:20px', bg: '#fff8e6' },
  { name: 'Contorno', text: 'CONTORNO', k: 0.12, props: { fontFamily: 'Bebas Neue', fill: 'rgba(0,0,0,0)', stroke: '#ff4f7b', sw: 0.025, charSpacing: 60 },
    css: 'font-family:"Bebas Neue";color:transparent;-webkit-text-stroke:1px #ff4f7b;font-size:24px;letter-spacing:.06em', bg: '#ffffff' },
  { name: 'Elegante', text: 'Elegante', k: 0.09, props: { fontFamily: 'Playfair Display', fontWeight: '900', fontStyle: 'italic', fill: '#1d1d1f' },
    css: 'font-family:"Playfair Display";font-weight:900;font-style:italic;color:#1d1d1f;font-size:20px', bg: '#f1ece4' },
  { name: 'Cómic', text: '¡BOOM!', k: 0.12, props: { fontFamily: 'Bangers', fill: '#ffd400', stroke: '#111111', sw: 0.05, charSpacing: 40, shadow: { color: '#111111', blur: 0, x: 0.05, y: 0.05 } },
    css: 'font-family:Bangers;color:#ffd400;-webkit-text-stroke:1px #111;paint-order:stroke fill;text-shadow:2px 2px 0 #111;font-size:24px;letter-spacing:.04em', bg: '#3aa0ff' },
  { name: 'Etiqueta', text: 'OFERTA', k: 0.07, props: { fontFamily: 'Montserrat', fontWeight: '900', fill: '#ffffff', textBackgroundColor: '#ff4f7b', charSpacing: 80 },
    css: 'font-family:Montserrat;font-weight:900;color:#fff;background:#ff4f7b;padding:2px 4px;font-size:15px;letter-spacing:.08em', bg: '#ffffff' },
  { name: 'Retro', text: 'Retro', k: 0.1, props: { fontFamily: 'Pacifico', fill: '#ff6b35', shadow: { color: '#2ec4b6', blur: 0, x: 0.04, y: 0.04 } },
    css: 'font-family:Pacifico;color:#ff6b35;text-shadow:2px 2px 0 #2ec4b6;font-size:20px', bg: '#fff3d6' },
  { name: 'Marcador', text: 'Marcador', k: 0.085, props: { fontFamily: 'Permanent Marker', fill: '#0a84ff' },
    css: 'font-family:"Permanent Marker";color:#0a84ff;font-size:18px', bg: '#ffffff' },
];

/** Escala de referencia del diseño (media geométrica de ancho y alto). */
const scaleOf = editor => clamp(Math.sqrt(editor.width * editor.height), 200, 6000);

async function addText(editor, text, props) {
  const fam = baseFamily(props.fontFamily);
  await ensureFont(fam, props.fontWeight || 'normal', props.fontStyle || 'normal');
  try { fabric.cache.clearFontCache(fam); } catch { /* nada */ }
  const t = new fabric.Textbox(text, {
    textAlign: 'center', fill: '#111111', fontFamily: 'Inter', lineHeight: 1.15, splitByGrapheme: false,
    paintFirst: 'stroke', strokeLineJoin: 'round', ...props, width: props.width || editor.width * 0.8,
  });
  editor.add(t, { center: true, select: true });
  return t;
}

function presetProps(editor, p) {
  const s = scaleOf(editor);
  const fontSize = Math.round(s * p.k);
  const { sw, shadow, ...rest } = p.props;
  const props = { ...rest, fontSize };
  if (sw) props.strokeWidth = Math.max(1, Math.round(fontSize * sw));
  if (shadow) props.shadow = new fabric.Shadow({ color: shadow.color, blur: Math.round(fontSize * shadow.blur), offsetX: Math.round(fontSize * shadow.x), offsetY: Math.round(fontSize * shadow.y) });
  return props;
}

// ---------- utilidades de color ----------
function toHex(c, fallback = '#000000') {
  if (!c || typeof c !== 'string') return fallback;
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
  try { const col = new fabric.Color(c); return '#' + col.toHex().slice(0, 6).toLowerCase(); } catch { return fallback; }
}

// ---------- estilos propios del panel ----------
function injectStyle() {
  if (document.getElementById('st-text')) return;
  document.head.append(el('style', { id: 'st-text' }, `
    .tx-add{display:grid;gap:8px}
    .tx-add button{justify-content:flex-start;text-align:left;width:100%}
    .tx-add .tx-h1{font:800 22px Outfit,Inter,sans-serif;min-height:52px}
    .tx-add .tx-h2{font:600 16px Outfit,Inter,sans-serif;min-height:44px}
    .tx-add .tx-p{font:400 13px Inter,sans-serif}
    .tx-presets .tile{aspect-ratio:4/3;line-height:1.1;text-align:center;padding:4px;overflow:hidden;white-space:nowrap}
    .tx-presets .tile .cap{font:600 10px Inter,sans-serif}
    [data-tool=text] [hidden]{display:none!important}
    .tx-toggles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
    .tx-toggles .chip{padding:0;font-size:14px}
    .tx-check{display:flex;align-items:center;gap:8px;font-size:13px;flex:none}
    .tx-check input{width:18px;height:18px;accent-color:var(--accent)}
  `));
}

export default {
  id: 'text', label: 'Texto', icon: 'text', order: 20, title: 'Texto',

  mount(pane, editor, ui) {
    injectStyle();
    const s = () => scaleOf(editor);

    // --- Agregar ---
    const add = el('div', { class: 'tx-add' },
      ui.button('Agregar un título', () => addText(editor, 'Tu título', { fontFamily: 'Outfit', fontWeight: '800', fontSize: Math.round(s() * 0.09), fill: '#111111' }), { block: true }),
      ui.button('Agregar un subtítulo', () => addText(editor, 'Tu subtítulo', { fontFamily: 'Outfit', fontWeight: '600', fontSize: Math.round(s() * 0.055), fill: '#222222' }), { block: true }),
      ui.button('Agregar texto de cuerpo', () => addText(editor, 'Escribí acá tu texto. Hacé doble clic para editarlo.', { fontFamily: 'Inter', fontSize: Math.round(s() * 0.032), fill: '#333333', width: editor.width * 0.6, lineHeight: 1.35 }), { block: true }),
    );
    const [b1, b2, b3] = add.children; b1.classList.add('tx-h1'); b2.classList.add('tx-h2'); b3.classList.add('tx-p');

    // --- Estilos listos ---
    const presets = el('div', { class: 'grid3 tx-presets' }, PRESETS.map(p => el('button', {
      class: 'tile', type: 'button', title: `Agregar estilo ${p.name}`, style: { background: p.bg },
      onclick: () => addText(editor, p.text.trim(), presetProps(editor, p)),
    }, el('span', { style: p.css }, p.text), el('span', { class: 'cap' }, p.name))));

    // --- Controles del texto seleccionado ---
    let targets = [];
    let syncing = false;
    const first = () => targets[0];
    const render = () => { targets.forEach(o => { o.dirty = true; o.setCoords(); }); editor.canvas.requestRenderAll(); };
    /** Aplica propiedades a todos los textos seleccionados. */
    const setProps = (props, commit = false) => {
      if (!targets.length || syncing) return;
      targets.forEach(o => {
        o.set(props);
        for (const k of Object.keys(props)) o.removeStyle?.(k);
        if (['fontSize', 'charSpacing', 'lineHeight', 'fontWeight', 'fontStyle', 'text', 'strokeWidth'].some(k => k in props)) o.initDimensions();
      });
      render();
      if (commit) editor.commit();
    };
    const commit = () => editor.commit();

    const textArea = ui.textInput({ label: 'Contenido', multiline: true,
      onInput: v => setProps({ text: v }), onChange: commit });

    const fontSel = ui.select({ label: 'Fuente', options: FONTS.map(f => [f, f]), value: 'Inter', onChange: async v => {
      if (!targets.length) return;
      const objs = targets.slice();
      await applyFont(editor, objs, v);
      editor.commit(); sync();
    } });
    [...fontSel.input.options].forEach(o => { o.style.fontFamily = `"${o.value}"${FALLBACK}`; });

    const size = ui.slider({ label: 'Tamaño', min: 6, max: 400, step: 1, value: 60, format: v => v + ' px',
      onInput: v => {
        // Si el texto fue escalado con las esquinas, se "hornea" la escala al cambiar el tamaño.
        targets.forEach(o => { if (o.scaleX !== 1 || o.scaleY !== 1) { o.set({ width: o.width * o.scaleX, scaleX: 1, scaleY: 1 }); } });
        setProps({ fontSize: v });
      }, onChange: commit });

    const color = ui.color({ label: 'Color', value: '#111111', onInput: v => setProps({ fill: v }), onChange: commit });

    const tBold = el('button', { class: 'chip', type: 'button', title: 'Negrita', style: { fontWeight: 800 } }, 'N');
    const tItalic = el('button', { class: 'chip', type: 'button', title: 'Cursiva', style: { fontStyle: 'italic', fontFamily: 'Georgia,serif' } }, 'K');
    const tUnder = el('button', { class: 'chip', type: 'button', title: 'Subrayado', style: { textDecoration: 'underline' } }, 'S');
    const tUpper = el('button', { class: 'chip', type: 'button', title: 'Mayúsculas', style: { fontSize: '11px' } }, 'AA');
    tBold.onclick = async () => {
      const on = !isBold(first());
      const w = on ? 'bold' : 'normal';
      await Promise.all(targets.map(o => ensureFont(o.fontFamily, w, o.fontStyle)));
      setProps({ fontWeight: w }, true); refreshTexts(editor); sync();
    };
    tItalic.onclick = async () => {
      const st = first()?.fontStyle === 'italic' ? 'normal' : 'italic';
      await Promise.all(targets.map(o => ensureFont(o.fontFamily, o.fontWeight, st)));
      setProps({ fontStyle: st }, true); refreshTexts(editor); sync();
    };
    tUnder.onclick = () => { setProps({ underline: !first()?.underline }, true); sync(); };
    tUpper.onclick = () => { toggleUpper(); sync(); };
    const toggles = el('div', { class: 'tx-toggles' }, tBold, tItalic, tUnder, tUpper);

    // Mayúsculas: Fabric no tiene text-transform, guardamos el texto original en erData.
    const toggleUpper = () => {
      if (!targets.length) return;
      const on = !first().erData?.upper;
      targets.forEach(o => {
        const d = { ...(o.erData || {}) };
        if (on) { d.upper = true; d.raw = o.text; o.set('text', o.text.toUpperCase()); }
        else {
          if (d.raw != null && d.raw.toUpperCase() === o.text) o.set('text', d.raw);
          delete d.upper; delete d.raw;
        }
        o.set('erData', d); o.initDimensions();
      });
      render(); editor.commit();
    };

    const align = ui.chips([['left', 'Izq.'], ['center', 'Centro'], ['right', 'Der.'], ['justify', 'Justif.']], 'center', v => setProps({ textAlign: v }, true));

    const spacing = ui.slider({ label: 'Espaciado entre letras', min: -100, max: 800, step: 5, value: 0, format: v => (v / 1000).toFixed(2) + ' em',
      onInput: v => setProps({ charSpacing: v }), onChange: commit });
    const lineH = ui.slider({ label: 'Interlineado', min: 0.6, max: 3, step: 0.05, value: 1.15, format: v => v.toFixed(2),
      onInput: v => setProps({ lineHeight: v }), onChange: commit });

    // Contorno
    const strokeColor = ui.color({ label: 'Color', value: '#000000', onInput: v => { if (first()?.strokeWidth > 0) setProps({ stroke: v }); }, onChange: v => { setProps({ stroke: v }); commit(); } });
    const strokeW = ui.slider({ label: 'Grosor', min: 0, max: 40, step: 0.5, value: 0, format: v => v + ' px',
      onInput: v => setProps({ strokeWidth: v, stroke: v > 0 ? strokeColor.input.value : null, paintFirst: 'stroke', strokeLineJoin: 'round' }), onChange: commit });

    // Sombra
    const shOn = el('input', { type: 'checkbox' });
    const shColor = ui.color({ label: 'Color', value: '#000000', onInput: () => applyShadow(), onChange: commit });
    const shBlur = ui.slider({ label: 'Desenfoque', min: 0, max: 80, value: 10, onInput: () => applyShadow(), onChange: commit });
    const shX = ui.slider({ label: 'Desplazamiento X', min: -60, max: 60, value: 4, onInput: () => applyShadow(), onChange: commit });
    const shY = ui.slider({ label: 'Desplazamiento Y', min: -60, max: 60, value: 4, onInput: () => applyShadow(), onChange: commit });
    const shBox = el('div', { class: 'stack' }, el('div', { class: 'grid2' }, shColor, shBlur), el('div', { class: 'grid2' }, shX, shY));
    const applyShadow = () => {
      shBox.hidden = !shOn.checked;
      setProps({ shadow: shOn.checked ? new fabric.Shadow({ color: shColor.input.value, blur: +shBlur.input.value, offsetX: +shX.input.value, offsetY: +shY.input.value }) : null });
    };
    shOn.onchange = () => { applyShadow(); commit(); };

    // Fondo detrás del texto
    const bgOn = el('input', { type: 'checkbox' });
    const bgColor = ui.color({ label: 'Color de fondo', value: '#ffeb3b', onInput: v => { if (bgOn.checked) setProps({ textBackgroundColor: v }); }, onChange: commit });
    bgOn.onchange = () => { bgColor.hidden = !bgOn.checked; setProps({ textBackgroundColor: bgOn.checked ? bgColor.input.value : '' }, true); };

    const opacity = ui.slider({ label: 'Opacidad', min: 0, max: 100, value: 100, format: v => v + '%',
      onInput: v => setProps({ opacity: v / 100 }), onChange: commit });

    const ctrl = el('div', { class: 'tx-ctrl stack' },
      textArea, fontSel, size,
      el('div', { class: 'grid2' }, color, el('div', { class: 'field' }, el('span', {}, 'Estilo'), toggles)),
      el('div', { class: 'field' }, el('span', {}, 'Alineación'), align),
      spacing, lineH,
      ui.section('Contorno', el('div', { class: 'grid2' }, strokeColor, strokeW)),
      ui.section('Sombra', el('label', { class: 'tx-check' }, shOn, el('span', {}, 'Agregar sombra')), shBox),
      ui.section('Fondo del texto', el('label', { class: 'tx-check' }, bgOn, el('span', {}, 'Resaltar con color')), bgColor),
      opacity,
    );
    const noSel = ui.hint('Seleccioná un texto del diseño para cambiar su fuente, color, contorno y más. Doble clic sobre el texto para escribir.');
    const selSec = ui.section('Texto seleccionado', noSel, ctrl);

    const isBold = o => !!o && (o.fontWeight === 'bold' || +o.fontWeight >= 600);

    /** Copia los valores del texto seleccionado a los controles. */
    function sync() {
      const o = first();
      ctrl.hidden = !o; noSel.hidden = !!o;
      if (!o) return;
      syncing = true;
      try {
        if (document.activeElement !== textArea.input) textArea.set(o.text);
        const fam = baseFamily(o.fontFamily);
        if (!FONTS.includes(fam)) fontSel.input.append(el('option', { value: fam }, fam));
        fontSel.set(fam);
        const fs = Math.round(o.fontSize * (o.scaleY || 1));
        size.input.max = Math.max(400, Math.round(scaleOf(editor) * 0.4), fs);
        size.set(fs);
        color.set(toHex(o.fill, '#111111'));
        tBold.setAttribute('aria-pressed', String(isBold(o)));
        tItalic.setAttribute('aria-pressed', String(o.fontStyle === 'italic'));
        tUnder.setAttribute('aria-pressed', String(!!o.underline));
        tUpper.setAttribute('aria-pressed', String(!!o.erData?.upper));
        align.set(o.textAlign || 'left');
        spacing.set(o.charSpacing || 0);
        lineH.set(o.lineHeight || 1.16);
        strokeW.set(o.stroke ? o.strokeWidth || 0 : 0);
        strokeColor.set(toHex(o.stroke, '#000000'));
        const sh = o.shadow;
        shOn.checked = !!sh; shBox.hidden = !sh;
        if (sh) { shColor.set(toHex(sh.color)); shBlur.set(sh.blur || 0); shX.set(sh.offsetX || 0); shY.set(sh.offsetY || 0); }
        bgOn.checked = !!o.textBackgroundColor; bgColor.hidden = !bgOn.checked;
        if (o.textBackgroundColor) bgColor.set(toHex(o.textBackgroundColor, '#ffeb3b'));
        opacity.set(Math.round((o.opacity ?? 1) * 100));
      } finally { syncing = false; }
    }

    this._update = target => {
      if (isText(target)) targets = [target];
      else if (target?.type === 'activeselection') targets = target.getObjects().filter(isText);
      else targets = [];
      sync();
      // Con un texto elegido, sus controles van primero (en el celular no hay que bajar para encontrarlos).
      const want = targets.length ? pane.firstChild : pane.lastChild;
      if (want !== selSec) {
        if (targets.length) { pane.prepend(selSec); pane.parentElement?.scrollTo?.({ top: 0 }); }
        else pane.append(selSec);
      }
    };

    pane.append(
      ui.section('Agregar texto', add),
      ui.section('Estilos de texto', presets),
      selSec,
    );

    editor.on('selection', ({ target }) => this._update(target));
    editor.on('change', () => { const a = editor.getActive(); this._update(a); });
    // Mientras se escribe sobre el lienzo, se actualiza el cuadro de contenido.
    editor.canvas.on('text:changed', e => { if (targets.includes(e.target) && document.activeElement !== textArea.input) textArea.set(e.target.text); });
    editor.canvas.on('object:scaling', e => { if (targets.includes(e.target)) size.set(Math.round(e.target.fontSize * e.target.scaleY)); });

    // Cuando llegan las fuentes (o un diseño guardado se carga antes que ellas), se vuelven a medir los textos.
    document.fonts?.addEventListener?.('loadingdone', () => refreshTexts(editor));
    document.fonts?.ready?.then(() => refreshTexts(editor));
    this._update(editor.getActive());
  },

  activate(editor) { this._update?.(editor.getActive()); },
  onSelection(target) { this._update?.(target); },
};
