// Herramienta "Ajustes": filtros con un clic, ajustes finos (luz, color, detalle, efectos),
// giro, volteo y recorte de la imagen seleccionada.
//
// Cómo se guarda el estado:
//   obj.erData = { ...otrosDatos, adjust:{...}, preset:'vivido', amount:100, cropBox:{ratio, zoom, x, y} }
//   obj.filters se reconstruye SIEMPRE a partir de erData (buildFilters) y se aplica con applyFilters().
//   Fabric serializa los filtros solos, así que el historial y el autoguardado los recuperan sin este módulo.
//   Importante: erData nunca se modifica en el lugar; siempre se asigna un objeto nuevo
//   (las instantáneas del historial pueden compartir la referencia).
//
// Viñeta: se hace con el filtro nativo BlendImage (modo 'multiply') y un degradado radial chico
//   (256 px) generado acá. Es una clase propia de Fabric, así que se deserializa aunque este módulo
//   todavía no se haya cargado (el diseño guardado se abre antes que las herramientas). El degradado se
//   centra en el recorte actual, para que la viñeta quede bien aunque la foto esté recortada.

import { el, clamp, debounce } from '../core/util.js';
import { editor as coreEditor } from '../core/editor.js';

const fabric = window.fabric;
const F = fabric.filters;

// ---------- valores por defecto ----------
const ADJ_DEFAULT = {
  brightness: 0, contrast: 0, saturation: 0, vibrance: 0, temperature: 0, hue: 0,
  exposure: 0, sharpen: 0, blur: 0, grain: 0, vignette: 0,
};
const CROP_DEFAULT = { ratio: 'free', zoom: 100, x: 50, y: 50 };

// ---------- matrices de color 4×5 (formato de fabric.filters.ColorMatrix) ----------
const ID = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
const LR = 0.2126, LG = 0.7152, LB = 0.0722;

/** Compone dos matrices: primero a, después b. */
function mul(b, a) {
  const out = new Array(20);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 5; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += b[i * 5 + k] * a[k * 5 + j];
      if (j === 4) s += b[i * 5 + 4];
      out[i * 5 + j] = s;
    }
  }
  return out;
}
const lerpM = (m, t) => m.map((v, i) => ID[i] + (v - ID[i]) * t);
const scaleM = (r, g = r, b = r, o = [0, 0, 0]) => [r, 0, 0, 0, o[0], 0, g, 0, 0, o[1], 0, 0, b, 0, o[2], 0, 0, 0, 1, 0];

const M = {
  brightness: v => scaleM(1, 1, 1, [v * 0.35, v * 0.35, v * 0.35]),             // v: -1..1
  contrast: v => { const f = v >= 0 ? 1 + v * 1.4 : 1 + v * 0.85; const o = 0.5 * (1 - f); return scaleM(f, f, f, [o, o, o]); },
  exposure: v => { const s = Math.pow(2, v * 1.3); return scaleM(s); },
  saturation: v => {
    const k = 1 + v; // 0 = gris, 2 = doble
    const a = (1 - k);
    return [a * LR + k, a * LG, a * LB, 0, 0, a * LR, a * LG + k, a * LB, 0, 0, a * LR, a * LG, a * LB + k, 0, 0, 0, 0, 0, 1, 0];
  },
  temperature: v => scaleM(1 + v * 0.12, 1 + v * 0.02, 1 - v * 0.14, [v * 0.05, v * 0.01, -v * 0.04]),
  hue: deg => {
    const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    return [
      LR + c * (1 - LR) - s * LR, LG - c * LG - s * LG, LB - c * LB + s * (1 - LB), 0, 0,
      LR - c * LR + s * 0.143, LG + c * (1 - LG) + s * 0.14, LB - c * LB - s * 0.283, 0, 0,
      LR - c * LR - s * (1 - LR), LG - c * LG + s * LG, LB + c * (1 - LB) + s * LB, 0, 0,
      0, 0, 0, 1, 0,
    ];
  },
  fade: v => scaleM(1 - v, 1 - v, 1 - v, [v * 0.5, v * 0.5, v * 0.5]),          // levanta negros (look mate)
  tint: ([r, g, b], s) => scaleM(1 - s + s * r, 1 - s + s * g, 1 - s + s * b),  // tiñe hacia un color (0..1)
  sepia: () => [0.393, 0.769, 0.189, 0, 0, 0.349, 0.686, 0.168, 0, 0, 0.272, 0.534, 0.131, 0, 0, 0, 0, 0, 1, 0],
  invert: () => scaleM(-1, -1, -1, [1, 1, 1]),
  raw: m => m,
};
// Matrices clásicas que trae Fabric
const FAB = {
  kodachrome: [1.12855, -0.39673, -0.03992, 0, 0.24991, -0.16404, 1.08352, -0.05498, 0, 0.09698, -0.16786, -0.56034, 1.60148, 0, 0.13972, 0, 0, 0, 1, 0],
  technicolor: [1.91252, -0.85453, -0.09155, 0, 0.04624, -0.30878, 1.76589, -0.10601, 0, -0.27589, -0.2311, -0.75018, 1.84759, 0, 0.12137, 0, 0, 0, 1, 0],
  polaroid: [1.438, -0.062, -0.062, 0, 0, -0.122, 1.378, -0.122, 0, 0, -0.016, -0.016, 1.483, 0, 0, 0, 0, 0, 1, 0],
  brownie: [0.5997, 0.34553, -0.27082, 0, 0.186, -0.0377, 0.86095, 0.15059, 0, -0.1449, 0.24113, -0.07441, 0.44972, 0, -0.02965, 0, 0, 0, 1, 0],
  vintage: [0.62793, 0.32021, -0.03965, 0, 0.03784, 0.02578, 0.64411, 0.03259, 0, 0.02926, 0.0466, -0.08512, 0.52416, 0, 0.02023, 0, 0, 0, 1, 0],
};

/** Compone una lista de operaciones [[nombre, ...args], ...] en una sola matriz. */
function compose(ops) {
  let m = ID;
  for (const [name, ...args] of ops) m = mul(M[name](...args), m);
  return m;
}

// ---------- filtros predefinidos ----------
// ops: operaciones de color; extra: grano/viñeta que también escalan con la intensidad.
const PRESETS = [
  { id: 'original', name: 'Original', ops: [] },
  { id: 'vivido', name: 'Vívido', ops: [['saturation', 0.4], ['contrast', 0.14], ['brightness', 0.02]] },
  { id: 'calido', name: 'Cálido', ops: [['temperature', 0.6], ['saturation', 0.1], ['brightness', 0.03]] },
  { id: 'frio', name: 'Frío', ops: [['temperature', -0.6], ['saturation', -0.05], ['brightness', 0.02]] },
  { id: 'byn', name: 'B/N', ops: [['saturation', -1], ['contrast', 0.12]] },
  { id: 'sepia', name: 'Sepia', ops: [['sepia'], ['contrast', 0.05]] },
  { id: 'retro', name: 'Retro', ops: [['raw', lerpM(M.sepia(), 0.4)], ['fade', 0.12], ['contrast', -0.08], ['temperature', 0.25]], extra: { grain: 18 } },
  { id: 'mate', name: 'Mate', ops: [['fade', 0.2], ['contrast', -0.12], ['saturation', -0.18]] },
  { id: 'drama', name: 'Drama', ops: [['contrast', 0.5], ['saturation', -0.3], ['brightness', -0.06]], extra: { vignette: 55 } },
  { id: 'noche', name: 'Noche', ops: [['temperature', -0.7], ['tint', [0.75, 0.85, 1.1], 0.4], ['brightness', -0.12], ['contrast', 0.15], ['saturation', -0.25]], extra: { vignette: 35 } },
  { id: 'vintage', name: 'Vintage', ops: [['raw', FAB.vintage], ['fade', 0.08]], extra: { vignette: 40, grain: 12 } },
  { id: 'pastel', name: 'Pastel', ops: [['fade', 0.22], ['saturation', -0.3], ['brightness', 0.08], ['tint', [1.05, 0.96, 1.05], 0.5]] },
  { id: 'kodachrome', name: 'Kodachrome', ops: [['raw', FAB.kodachrome]] },
  { id: 'technicolor', name: 'Technicolor', ops: [['raw', FAB.technicolor], ['saturation', -0.1]] },
  { id: 'polaroid', name: 'Polaroid', ops: [['raw', FAB.polaroid], ['fade', 0.06]] },
  { id: 'dorado', name: 'Dorado', ops: [['temperature', 0.45], ['tint', [1.08, 0.98, 0.78], 0.6], ['contrast', 0.1], ['saturation', 0.15]] },
  { id: 'pop', name: 'Pop', ops: [['saturation', 0.75], ['contrast', 0.28], ['hue', 6]] },
  { id: 'lomo', name: 'Lomo', ops: [['contrast', 0.35], ['saturation', 0.3], ['temperature', 0.15]], extra: { vignette: 75 } },
  { id: 'cine', name: 'Cine', ops: [['contrast', 0.2], ['tint', [0.92, 1.0, 1.08], 0.5], ['saturation', -0.12], ['fade', 0.05]], extra: { vignette: 25 } },
  { id: 'brownie', name: 'Café', ops: [['raw', FAB.brownie]] },
  { id: 'noir', name: 'Noir', ops: [['saturation', -1], ['contrast', 0.6], ['brightness', -0.05]], extra: { vignette: 50, grain: 10 } },
  { id: 'negativo', name: 'Negativo', ops: [['invert']] },
];
const presetMatrix = new Map(PRESETS.map(p => [p.id, compose(p.ops)]));
const presetById = id => PRESETS.find(p => p.id === id) || PRESETS[0];

// ---------- estado ----------
function readState(img) {
  const d = img?.erData || {};
  return {
    adjust: { ...ADJ_DEFAULT, ...(d.adjust || {}) },
    preset: presetById(d.preset).id,
    amount: d.amount ?? 100,
    cropBox: { ...CROP_DEFAULT, ...(d.cropBox || {}) },
  };
}

/** Guarda el estado en erData con un objeto NUEVO (no mutar: el historial comparte referencias). */
function writeState(img, st) {
  img.erData = {
    ...(img.erData || {}),
    adjust: { ...st.adjust }, preset: st.preset, amount: st.amount, cropBox: { ...st.cropBox },
  };
}

const isNeutralAdjust = a => Object.keys(ADJ_DEFAULT).every(k => !a[k]);

// ---------- viñeta (degradado para BlendImage) ----------
const vigCache = new Map(); // clave → FabricImage del degradado

/** w,h: tamaño original; crop: {x,y,w,h} en px del original; s: 0..1 */
function vignetteImage(w, h, crop, s) {
  const long = 256;
  const gw = w >= h ? long : Math.max(8, Math.round(long * w / h));
  const gh = h >= w ? long : Math.max(8, Math.round(long * h / w));
  const fx = gw / w, fy = gh / h;
  const cx = (crop.x + crop.w / 2) * fx, cy = (crop.y + crop.h / 2) * fy;
  const rx = Math.max(1, crop.w / 2 * fx), ry = Math.max(1, crop.h / 2 * fy);
  const key = [gw, gh, Math.round(cx), Math.round(cy), Math.round(rx), Math.round(ry), Math.round(s * 100)].join('_');
  let img = vigCache.get(key);
  if (img) return img;
  const c = document.createElement('canvas'); c.width = gw; c.height = gh;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, gw, gh);
  g.translate(cx, cy); g.scale(rx, ry);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1.45);
  const edge = Math.round(255 * (1 - s * 0.88));
  grad.addColorStop(0, '#fff');
  grad.addColorStop(0.38, '#fff');
  grad.addColorStop(0.7, `rgb(${Math.round((255 + edge) / 2)},${Math.round((255 + edge) / 2)},${Math.round((255 + edge) / 2)})`);
  grad.addColorStop(1, `rgb(${edge},${edge},${edge})`);
  g.fillStyle = grad; g.fillRect(-gw / rx * 2 - 2, -gh / ry * 2 - 2, gw / rx * 4 + 4, gh / ry * 4 + 4);
  img = new fabric.FabricImage(c);
  vigCache.set(key, img);
  if (vigCache.size > 24) { // liberamos los más viejos (y su textura en WebGL)
    const [k0, old] = vigCache.entries().next().value;
    vigCache.delete(k0);
    try { fabric.getFilterBackend?.(false)?.evictCachesForKey?.(old.cacheKey); } catch { /* nada */ }
  }
  return img;
}

// ---------- cadena de filtros ----------
/**
 * Arma la lista de filtros de Fabric para un estado.
 * geo: { w, h, crop:{x,y,w,h} } tamaño del bitmap original y recorte (para centrar la viñeta).
 */
function buildFilters(st, geo, { presetOnly = false } = {}) {
  const a = presetOnly ? ADJ_DEFAULT : st.adjust;
  const p = presetById(st.preset);
  const t = clamp(st.amount, 0, 100) / 100;
  const list = [];
  // 1) color: filtro elegido (mezclado con el original según la intensidad) + ajustes de luz y color
  let m = ID;
  if (p.id !== 'original' && t > 0) m = lerpM(presetMatrix.get(p.id), t);
  const ops = [];
  if (a.exposure) ops.push(['exposure', a.exposure / 100]);
  if (a.brightness) ops.push(['brightness', a.brightness / 100]);
  if (a.contrast) ops.push(['contrast', a.contrast / 100]);
  if (a.saturation) ops.push(['saturation', a.saturation / 100]);
  if (a.temperature) ops.push(['temperature', a.temperature / 100]);
  if (a.hue) ops.push(['hue', a.hue]);
  if (ops.length) m = mul(compose(ops), m);
  if (m.some((v, i) => Math.abs(v - ID[i]) > 1e-6)) list.push(new F.ColorMatrix({ matrix: m.map(v => +v.toFixed(5)) }));
  // 2) intensidad (vibrance) de Fabric
  if (a.vibrance) list.push(new F.Vibrance({ vibrance: a.vibrance / 100 }));
  // 3) nitidez: convolución "sharpen"
  if (a.sharpen > 0) {
    const k = a.sharpen / 100;
    list.push(new F.Convolute({ matrix: [0, -k, 0, -k, 1 + 4 * k, -k, 0, -k, 0].map(v => +v.toFixed(4)) }));
  }
  // 4) desenfoque
  if (a.blur > 0) list.push(new F.Blur({ blur: +(a.blur / 100 * 0.6).toFixed(4) }));
  // 5) grano y viñeta (del ajuste + del filtro elegido)
  const ex = p.extra || {};
  const grain = clamp(a.grain + (ex.grain || 0) * t, 0, 100);
  if (grain > 0) list.push(new F.Noise({ noise: Math.round(grain * 1.6) }));
  const vig = clamp(a.vignette + (ex.vignette || 0) * t, 0, 100) / 100;
  if (vig > 0 && geo) list.push(new F.BlendImage({ image: vignetteImage(geo.w, geo.h, geo.crop, vig), mode: 'multiply' }));
  return list;
}

/** Tamaño del bitmap original de una imagen de Fabric. */
function origSize(img) {
  const e = img.getOriginalElement?.() || img._originalElement || img.getElement();
  return { w: e?.naturalWidth || e?.width || img.width, h: e?.naturalHeight || e?.height || img.height };
}
const geoOf = img => {
  const { w, h } = origSize(img);
  return { w, h, crop: { x: img.cropX || 0, y: img.cropY || 0, w: img.width, h: img.height } };
};

// Backend 2D propio (para vistas previas y para cuando WebGL anda por software).
let c2d = null;
const get2d = () => (c2d ||= new fabric.Canvas2dFilterBackend());

/** Corre fn con el backend 2D de Fabric y después restaura el que estaba. */
function with2d(fn) {
  const prev = fabric.getFilterBackend();
  fabric.setFilterBackend(get2d());
  try { return fn(); } finally { fabric.setFilterBackend(prev); }
}

// ¿WebGL es lento? (p. ej. sin placa de video, WebGL emulado por software tarda ~300 ms por pasada).
let glSlow = null;
function isGLSlow() {
  if (glSlow !== null) return glSlow;
  glSlow = false;
  try {
    const backend = fabric.getFilterBackend();
    if (!(backend instanceof fabric.WebGLFilterBackend)) return glSlow;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const probe = new fabric.FabricImage(c);
    probe.filters = [new F.ColorMatrix({ matrix: [1.1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0] })];
    probe.applyFilters(); // la primera compila el shader
    const t = performance.now(); probe.applyFilters();
    glSlow = performance.now() - t > 40;
    probe.dispose?.();
  } catch { glSlow = true; }
  return glSlow;
}

/**
 * Aplica los filtros de una imagen eligiendo el motor:
 * - WebGL normalmente;
 * - 2D si la imagen supera el tamaño de textura de WebGL, si WebGL falla, o si WebGL es lento
 *   (salvo desenfoque en imágenes grandes, donde aun así conviene WebGL).
 */
function applyFiltersSafe(img) {
  const { w, h } = origSize(img);
  const backend = fabric.getFilterBackend?.();
  const isGL = backend instanceof fabric.WebGLFilterBackend;
  if (!isGL) { img.applyFilters(); return; }
  const tooBig = Math.max(w, h) > (backend.tileSize || fabric.config.textureSize);
  const heavyBlur = (img.filters || []).some(f => f.type === 'Blur') && w * h > 1e6;
  if (tooBig || (isGLSlow() && !heavyBlur)) { with2d(() => img.applyFilters()); return; }
  try { img.applyFilters(); } catch (e) { console.warn('Filtro WebGL falló, uso 2D', e); with2d(() => img.applyFilters()); }
}

/** Reconstruye y aplica los filtros de una imagen a partir de su erData. */
function rebuild(img) {
  const st = readState(img);
  img.filters = buildFilters(st, geoOf(img));
  applyFiltersSafe(img);
  img.set('dirty', true);
}

// ---------- recorte ----------
function cropRect(img, cb) {
  const { w: W, h: H } = origSize(img);
  const r = cb.ratio === 'free' ? W / H : (() => { const [a, b] = cb.ratio.split(':').map(Number); return a / b; })();
  let w, h;
  if (W / H > r) { h = H; w = H * r; } else { w = W; h = W / r; }
  const z = clamp(cb.zoom, 20, 100) / 100;
  w = Math.max(8, Math.round(w * z)); h = Math.max(8, Math.round(h * z));
  w = Math.min(w, W); h = Math.min(h, H);
  return { x: Math.round((W - w) * clamp(cb.x, 0, 100) / 100), y: Math.round((H - h) * clamp(cb.y, 0, 100) / 100), w, h };
}

function applyCrop(img, cb) {
  const c = cropRect(img, cb);
  const center = img.getCenterPoint();
  img.set({ cropX: c.x, cropY: c.y, width: c.w, height: c.h, dirty: true });
  img.setPositionByOrigin(center, 'center', 'center');
  img.setCoords();
}

// ---------- estilos propios ----------
function injectStyle() {
  if (document.getElementById('st-filters')) return;
  document.head.append(el('style', { id: 'st-filters' }, `
.flt-root [hidden]{display:none!important}
.flt-tabs{margin:0 0 4px}
.flt-presets{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.flt-presets .tile{aspect-ratio:auto;height:auto;display:block;text-align:left}
.flt-presets .tile canvas{aspect-ratio:1;height:auto;background:#000}
.flt-presets .tile .cap{position:static;background:none;color:var(--muted);padding:3px 4px 4px;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.flt-presets .tile[aria-pressed=true]{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.flt-presets .tile[aria-pressed=true] .cap{color:var(--ink)}
.flt-sub{margin:4px 0 0;font-size:11px;font-weight:700;color:var(--dim);text-transform:uppercase;letter-spacing:.05em}
.flt-ratio>.chip{flex:1 0 auto;padding:0 8px}
.flt-amount{margin-top:12px}
.flt-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.flt-actions .btn{font-size:12.5px}
@media (max-width:720px){
  .flt-presets{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:76px;overflow-x:auto;padding-bottom:4px;scroll-snap-type:x proximity}
  .flt-presets .tile{scroll-snap-align:start}
}`));
}

// ---------- herramienta ----------
let ed = null;
let target = null;          // imagen que muestra el panel
let state = null;           // estado de trabajo (copia)
let refs = {};              // nodos del panel
let raf = 0;
let thumbsKey = '';
let thumbImg = null;        // FabricImage chiquita para las vistas previas

function scheduleLive() {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; pushState(false); });
}

/** Lleva el estado de trabajo a la imagen. commit=true guarda en el historial. */
function pushState(commit, { crop = false } = {}) {
  if (raf && commit) { cancelAnimationFrame(raf); raf = 0; }
  const img = target;
  if (!img || !img.canvas) return;
  writeState(img, state);
  if (crop) applyCrop(img, state.cropBox);
  try { rebuild(img); } catch (e) { console.error(e); ed.toast('No se pudo aplicar el ajuste', 'err'); }
  ed.canvas.requestRenderAll();
  if (commit) ed.commit();
}

function setAdjust(key, v, commit) {
  if (!target) return;
  state = { ...state, adjust: { ...state.adjust, [key]: v } };
  commit ? pushState(true) : scheduleLive();
}

function choosePreset(id) {
  if (!target) return;
  state = { ...state, preset: id, amount: state.preset === id ? state.amount : 100 };
  syncUI();
  pushState(true);
}

/** Copia los valores del estado a los controles del panel. */
function syncUI() {
  if (!refs.root) return;
  const has = !!target;
  refs.empty.hidden = has;
  refs.body.hidden = !has;
  if (!has) return;
  for (const [k, s] of Object.entries(refs.sliders)) s.set(state.adjust[k]);
  refs.amount.set(state.amount);
  refs.amountWrap.hidden = state.preset === 'original';
  for (const b of refs.presets.children) b.setAttribute('aria-pressed', String(b.dataset.id === state.preset));
  refs.ratio.set(state.cropBox.ratio);
  refs.zoom.set(state.cropBox.zoom); refs.cx.set(state.cropBox.x); refs.cy.set(state.cropBox.y);
}

/** Vuelve a leer qué imagen está seleccionada. */
function refresh() {
  const img = ed?.getActiveImage() || null;
  if (raf) { cancelAnimationFrame(raf); raf = 0; }
  target = img;
  state = img ? readState(img) : null;
  syncUI();
  if (img) drawThumbsSoon();
}

// Vistas previas en vivo de cada filtro, sobre una copia chica de la imagen (respeta el recorte).
const drawThumbsSoon = debounce(() => drawThumbs(), 120);
function drawThumbs(force = false) {
  const img = target;
  if (!img || !refs.presets || refs.body.hidden) return;
  const src = img.getOriginalElement?.() || img._originalElement;
  if (!src) return;
  const key = [img.cacheKey, src.src?.length || src.width, img.cropX, img.cropY, img.width, img.height].join('|');
  if (!force && key === thumbsKey) return;
  thumbsKey = key;
  const T = 96;
  const s = Math.max(T / img.width, T / img.height);
  const tw = Math.max(1, Math.round(img.width * s)), th = Math.max(1, Math.round(img.height * s));
  const base = document.createElement('canvas'); base.width = T; base.height = T;
  const g = base.getContext('2d');
  try {
    g.drawImage(src, img.cropX || 0, img.cropY || 0, img.width, img.height, (T - tw) / 2, (T - th) / 2, tw, th);
  } catch { return; }
  thumbImg = new fabric.FabricImage(base);
  const geo = { w: T, h: T, crop: { x: 0, y: 0, w: T, h: T } };
  for (const tile of refs.presets.children) {
    const cv = tile.querySelector('canvas');
    const ctx = cv.getContext('2d');
    try {
      thumbImg.filters = buildFilters({ adjust: ADJ_DEFAULT, preset: tile.dataset.id, amount: 100 }, geo, { presetOnly: true });
      with2d(() => thumbImg.applyFilters());
      ctx.clearRect(0, 0, T, T);
      ctx.drawImage(thumbImg.getElement(), 0, 0, T, T);
    } catch (e) { console.warn('Vista previa', e); ctx.drawImage(base, 0, 0); }
  }
}

function transform(fn) {
  const img = target; if (!img) return;
  fn(img);
  img.setCoords();
  ed.canvas.requestRenderAll();
  ed.commit();
}

function mount(pane, editor, ui) {
  ed = editor;
  injectStyle();
  pane.classList.add('flt-root');
  // Texturas grandes: Fabric usa 4096 por defecto; si la placa admite menos, Fabric cae solo al modo 2D.
  // Las imágenes más grandes que la textura se filtran en 2D (applyFiltersSafe).

  const empty = ui.empty('Seleccioná una imagen del diseño para aplicarle filtros y ajustes.');
  const body = el('div', { class: 'stack' });

  // --- pestañas ---
  const secFilters = el('div'), secAdjust = el('div'), secCrop = el('div');
  const tabs = ui.chips([['filtros', 'Filtros'], ['ajustes', 'Ajustes'], ['recortar', 'Recortar y girar']], 'filtros', v => {
    secFilters.hidden = v !== 'filtros'; secAdjust.hidden = v !== 'ajustes'; secCrop.hidden = v !== 'recortar';
    if (v === 'filtros') drawThumbs();
  });
  tabs.classList.add('flt-tabs');
  secAdjust.hidden = true; secCrop.hidden = true;

  // --- filtros predefinidos ---
  const presets = el('div', { class: 'flt-presets', role: 'list' });
  for (const p of PRESETS) {
    const cv = el('canvas', { width: 96, height: 96 });
    presets.append(el('button', { class: 'tile', type: 'button', 'data-id': p.id, title: p.name, 'aria-pressed': 'false', onclick: () => choosePreset(p.id) },
      cv, el('span', { class: 'cap' }, p.name)));
  }
  const amount = ui.slider({
    label: 'Intensidad del filtro', min: 0, max: 100, value: 100, format: v => v + '%',
    onInput: v => { if (!target) return; state = { ...state, amount: v }; scheduleLive(); },
    onChange: v => { if (!target) return; state = { ...state, amount: v }; pushState(true); },
  });
  const amountWrap = el('div', { class: 'flt-amount' }, amount);
  secFilters.append(ui.section(null, presets, amountWrap));

  // --- ajustes ---
  const sliders = {};
  const sl = (key, label, min, max, fmt = v => (v > 0 ? '+' : '') + v) => {
    sliders[key] = ui.slider({ label, min, max, value: 0, format: fmt, onInput: v => setAdjust(key, v, false), onChange: v => setAdjust(key, v, true) });
    // doble clic vuelve a cero
    sliders[key].input.addEventListener('dblclick', () => { sliders[key].set(0); setAdjust(key, 0, true); });
    return sliders[key];
  };
  const pos = v => String(v);
  secAdjust.append(
    ui.section('Luz',
      el('div', { class: 'stack' },
        sl('brightness', 'Brillo', -100, 100), sl('contrast', 'Contraste', -100, 100), sl('exposure', 'Exposición', -100, 100))),
    ui.section('Color',
      el('div', { class: 'stack' },
        sl('saturation', 'Saturación', -100, 100), sl('vibrance', 'Intensidad', -100, 100),
        sl('temperature', 'Temperatura', -100, 100), sl('hue', 'Tono', -180, 180, v => v + '°'))),
    ui.section('Detalle y efectos',
      el('div', { class: 'stack' },
        sl('sharpen', 'Nitidez', 0, 100, pos), sl('blur', 'Desenfoque', 0, 100, pos),
        sl('grain', 'Grano', 0, 100, pos), sl('vignette', 'Viñeta', 0, 100, pos),
        ui.hint('Doble clic en un deslizador lo vuelve a cero.'))),
  );

  // --- acciones ---
  const actions = el('div', { class: 'flt-actions' },
    ui.button('Restablecer', () => {
      if (!target) return;
      state = { ...state, adjust: { ...ADJ_DEFAULT }, preset: 'original', amount: 100 };
      syncUI(); pushState(true);
      ed.toast('Ajustes restablecidos');
    }),
    ui.button('Aplicar a todas', () => {
      if (!target) return;
      const imgs = ed.canvas.getObjects().filter(o => o.type === 'image');
      ed.batch(() => {
        for (const o of imgs) {
          const st = readState(o);
          writeState(o, { ...st, adjust: { ...state.adjust }, preset: state.preset, amount: state.amount });
          try { rebuild(o); } catch (e) { console.error(e); }
        }
      });
      ed.canvas.requestRenderAll(); ed.commit();
      ed.toast(`Aplicado a ${imgs.length} ${imgs.length === 1 ? 'imagen' : 'imágenes'}`, 'ok');
    }, { title: 'Aplicar a todas las imágenes del diseño' }),
  );

  // --- recortar y girar ---
  const setCrop = (patch, commit) => {
    if (!target) return;
    state = { ...state, cropBox: { ...state.cropBox, ...patch } };
    if (commit) pushState(true, { crop: true });
    else { // en vivo: recorte inmediato (barato) y filtros en el próximo cuadro
      applyCrop(target, state.cropBox); ed.canvas.requestRenderAll(); scheduleLive();
    }
  };
  const ratio = ui.chips([['free', 'Original'], ['1:1', '1:1'], ['4:5', '4:5'], ['16:9', '16:9'], ['9:16', '9:16'], ['3:2', '3:2']], 'free',
    v => { setCrop({ ratio: v, x: 50, y: 50 }, true); syncUI(); drawThumbsSoon(); });
  ratio.classList.add('flt-ratio');
  // "Acercar": 0 = sin recorte, 80 = 5×. Internamente cropBox.zoom = % del lado que queda (100..20).
  const fmtZoom = v => (100 / (100 - v)).toFixed(1).replace('.', ',') + '×';
  const zoomSl = ui.slider({ label: 'Acercar', min: 0, max: 80, value: 0, format: fmtZoom,
    onInput: v => setCrop({ zoom: 100 - v }, false), onChange: v => { setCrop({ zoom: 100 - v }, true); drawThumbsSoon(); } });
  const zoom = { set: z => zoomSl.set(100 - z) };
  const cx = ui.slider({ label: 'Posición horizontal', min: 0, max: 100, value: 50, format: v => v + '%',
    onInput: v => setCrop({ x: v }, false), onChange: v => { setCrop({ x: v }, true); drawThumbsSoon(); } });
  const cy = ui.slider({ label: 'Posición vertical', min: 0, max: 100, value: 50, format: v => v + '%',
    onInput: v => setCrop({ y: v }, false), onChange: v => { setCrop({ y: v }, true); drawThumbsSoon(); } });

  const rotate = deg => transform(img => {
    const c = img.getCenterPoint();
    img.set('angle', ((Math.round((img.angle || 0) / 90) * 90 + deg) % 360 + 360) % 360);
    img.setPositionByOrigin(c, 'center', 'center');
  });
  secCrop.append(
    ui.section('Girar y voltear',
      el('div', { class: 'grid2' },
        ui.button('Girar ⟲ 90°', () => rotate(-90)),
        ui.button('Girar ⟳ 90°', () => rotate(90)),
        ui.button('Horizontal', () => transform(img => img.set('flipX', !img.flipX)), { icon: 'flipH', title: 'Voltear horizontal' }),
        ui.button('Vertical', () => transform(img => img.set('flipY', !img.flipY)), { icon: 'flipV', title: 'Voltear vertical' }))),
    ui.section('Recortar',
      el('div', { class: 'stack' },
        el('div', { class: 'field' }, el('span', {}, 'Proporción'), ratio),
        zoomSl, cx, cy,
        ui.button('Quitar recorte', () => { setCrop({ ...CROP_DEFAULT }, true); syncUI(); drawThumbsSoon(); }, { icon: 'crop', block: true }),
        ui.hint('El recorte no borra nada: podés cambiarlo o quitarlo cuando quieras.'))),
  );

  body.append(tabs, secFilters, secAdjust, secCrop, ui.section(null, actions));
  pane.append(empty, body);
  refs = { root: pane, empty, body, sliders, amount, amountWrap, presets, ratio, zoom, cx, cy };

  // Después de deshacer/rehacer o cargar, las imágenes son objetos nuevos: releemos.
  editor.on('change', ({ reason }) => { if (reason !== 'commit' && ui.activeTool === 'filters') refresh(); });
  refresh();
}

export default {
  id: 'filters', label: 'Ajustes', icon: 'filters', order: 40, title: 'Ajustes y filtros',
  mount,
  activate() { refresh(); drawThumbs(true); },
  deactivate() { if (raf) { cancelAnimationFrame(raf); raf = 0; pushState(true); } },
  onSelection() { refresh(); },
};

// Al cargar o deshacer, Fabric vuelve a aplicar los filtros con WebGL. Las imágenes más grandes que la
// textura de WebGL saldrían mal: se las vuelve a filtrar en 2D.
function fixOversize() {
  const backend = fabric.getFilterBackend?.(false);
  if (!(backend instanceof fabric.WebGLFilterBackend)) return;
  let n = 0;
  for (const o of coreEditor.canvas?.getObjects() || []) {
    if (o.type !== 'image' || !o.filters?.length) continue;
    const { w, h } = origSize(o);
    if (Math.max(w, h) > (backend.tileSize || fabric.config.textureSize)) { try { with2d(() => o.applyFilters()); n++; } catch (e) { console.warn(e); } }
  }
  if (n) coreEditor.canvas.requestRenderAll();
}
coreEditor.on('change', ({ reason }) => { if (reason === 'history' || reason === 'load') fixOversize(); });
setTimeout(fixOversize, 0);

// Para pruebas y para otros módulos: armar filtros a partir de un estado.
export { buildFilters, readState, PRESETS };
