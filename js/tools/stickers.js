// Herramienta "Stickers": convierte una foto en sticker (sujeto recortado + borde blanco + sombra),
// le suma un texto tipo meme, lo exporta en PNG o WebP para WhatsApp y ofrece insignias vectoriales listas.
import { el, uid, loadImage, canvasToBlob, nextFrame } from '../core/util.js';

const fabric = window.fabric;

// ---------- estado del módulo ----------
const state = {
  source: null,        // canvas con la foto original
  sourceKey: null,     // identifica la foto para la caché del recorte
  cutout: null,        // canvas recortado (caché)
  cutoutKey: null,
  opts: { auto: true, shape: 'rounded', thickness: 14, color: '#ffffff', shadow: true, rotation: 0 },
  result: null,        // último sticker generado (canvas)
  lastObj: null,       // último objeto colocado en el lienzo
};
// Fuente de cada sticker colocado (por erData.sid), para poder retocarlo al volver a seleccionarlo.
const placed = new Map();

const WORK = 1024;      // lado máximo de trabajo del sujeto (px)
const STICKER = 512;    // escala de referencia del grosor del borde
const MARGIN = 16;      // margen recomendado alrededor del sticker en 512×512

// ---------- utilidades de imagen ----------
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/** Lee los píxeles de un canvas copiándolo a uno nuevo preparado para lecturas (evita avisos y lentitud). */
function readPixels(src, w = src.width, h = src.height) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0, w, h);
  return g.getImageData(0, 0, c.width, c.height).data;
}

/** Recorta los márgenes transparentes. Devuelve un canvas nuevo (o el mismo si está vacío). */
function trimCanvas(src, threshold = 8) {
  const w = src.width, h = src.height;
  const data = readPixels(src);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[row + x * 4 + 3] > threshold) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return src;
  const out = makeCanvas(x1 - x0 + 1, y1 - y0 + 1);
  out.getContext('2d').drawImage(src, -x0, -y0);
  return out;
}

/** ¿La imagen ya trae transparencia útil? (p. ej. un PNG recortado) */
function hasTransparency(c) {
  const s = Math.min(1, 256 / Math.max(c.width, c.height));
  const d = readPixels(c, Math.max(1, Math.round(c.width * s)), Math.max(1, Math.round(c.height * s)));
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 200) n++;
  return n / (d.length / 4) > 0.03;
}

/** Transformada de distancia euclídea (Felzenszwalb) en una dimensión. */
function edt1d(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dq = q - v[k];
    d[q] = dq * dq + f[v[k]];
  }
}

/** Distancia (en px) de cada píxel al píxel opaco más cercano (alfa >= 128). */
function distanceToSubject(alpha, w, h) {
  const INF = 1e20;
  const grid = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = alpha[i] >= 128 ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  // columnas
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  // filas
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) f[x] = grid[o + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[o + x] = Math.sqrt(d[x]);
  }
  return grid;
}

/** Capa del contorno: el sujeto "engordado" r px, pintado de un color, con borde suavizado. */
function outlineLayer(subject, r, color) {
  const w = subject.width, h = subject.height;
  const src = readPixels(subject);
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = src[i * 4 + 3];
  const dist = distanceToSubject(alpha, w, h);
  const out = makeCanvas(w, h);
  const g = out.getContext('2d');
  const img = g.createImageData(w, h);
  const px = img.data;
  const [cr, cg, cb] = hexToRgb(color);
  for (let i = 0; i < w * h; i++) {
    const a = Math.max(alpha[i] / 255, Math.min(1, Math.max(0, r + 0.5 - dist[i])));
    if (a <= 0) continue;
    const j = i * 4;
    px[j] = cr; px[j + 1] = cg; px[j + 2] = cb; px[j + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  return out;
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Recorta una foto opaca con forma redondeada o circular (cuando no se usa el recorte automático). */
function shapeClip(src, shape) {
  const w = src.width, h = src.height;
  if (shape === 'circle') {
    const s = Math.min(w, h);
    const out = makeCanvas(s, s); const g = out.getContext('2d');
    g.beginPath(); g.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); g.clip();
    g.drawImage(src, (s - w) / 2, (s - h) / 2);
    return out;
  }
  const out = makeCanvas(w, h); const g = out.getContext('2d');
  const r = Math.min(w, h) * 0.12;
  g.beginPath();
  if (g.roundRect) g.roundRect(0, 0, w, h, r); else g.rect(0, 0, w, h);
  g.clip(); g.drawImage(src, 0, 0);
  return out;
}

/**
 * Arma el sticker: sujeto (ya con transparencia) + contorno + sombra + rotación, sin márgenes vacíos.
 * opts.thickness está expresado en px sobre un sticker de 512 px.
 */
export function buildSticker(subjectIn, { thickness = 14, color = '#ffffff', shadow = true, rotation = 0 } = {}) {
  let subject = trimCanvas(subjectIn);
  // Escala de trabajo: el sujeto ocupa hasta WORK px de lado
  // (si es muy chico lo agrandamos a 512 para que el borde salga nítido)
  const side = Math.max(subject.width, subject.height);
  const s = side > WORK ? WORK / side : Math.max(1, STICKER / side);
  const M = Math.max(subject.width, subject.height) * s;
  const r = thickness * M / (STICKER - 2 * MARGIN);
  const blur = shadow ? M * 0.03 : 0, offY = shadow ? M * 0.02 : 0;
  const pad = Math.ceil(r + blur * 2 + offY + 4);
  const base = makeCanvas(subject.width * s + pad * 2, subject.height * s + pad * 2);
  const bg = base.getContext('2d');
  bg.imageSmoothingQuality = 'high';
  bg.drawImage(subject, pad, pad, subject.width * s, subject.height * s);
  subject = base; // sujeto escalado y con margen

  const out = makeCanvas(subject.width, subject.height);
  const g = out.getContext('2d');
  const layer = r > 0.25 ? outlineLayer(subject, r, color) : subject;
  if (shadow) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = blur; g.shadowOffsetY = offY;
    g.drawImage(layer, 0, 0);
    g.restore();
  } else g.drawImage(layer, 0, 0);
  if (layer !== subject) g.drawImage(subject, 0, 0);

  let res = out;
  if (rotation) {
    const a = rotation * Math.PI / 180, cos = Math.abs(Math.cos(a)), sin = Math.abs(Math.sin(a));
    const rw = out.width * cos + out.height * sin, rh = out.width * sin + out.height * cos;
    res = makeCanvas(rw, rh);
    const rg = res.getContext('2d');
    rg.imageSmoothingQuality = 'high';
    rg.translate(res.width / 2, res.height / 2); rg.rotate(a);
    rg.drawImage(out, -out.width / 2, -out.height / 2);
  }
  return trimCanvas(res, 2);
}

// ---------- fuentes ----------
let fontsReady = null;
function loadFonts() {
  if (!fontsReady) {
    const fams = ['Bangers', 'Anton', 'Lobster'];
    const load = Promise.all(fams.map(f => document.fonts?.load(`40px "${f}"`).catch(() => null)));
    fontsReady = Promise.race([load, new Promise(r => setTimeout(r, 2500))]);
  }
  return fontsReady;
}

// ---------- insignias vectoriales ----------
function starPoints(n, R, r) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 ? r : R, a = -Math.PI / 2 + i * Math.PI / n;
    pts.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad });
  }
  return pts;
}

const shadow = () => new fabric.Shadow({ color: 'rgba(0,0,0,0.28)', blur: 16, offsetX: 0, offsetY: 7 });
const C = { originX: 'center', originY: 'center', left: 0, top: 0 };
const HEART = 'M 150 75 C 120 20 30 30 35 105 C 40 165 110 200 150 250 C 190 200 260 165 265 105 C 270 30 180 20 150 75 Z';

function txt(str, { font = 'Bangers', size = 80, fill = '#fff', stroke = '#000', sw = 8, angle = 0, top = 0 } = {}) {
  return new fabric.FabricText(str, {
    ...C, top, angle, fontFamily: font, fontSize: size, fill, stroke, strokeWidth: sw,
    paintFirst: 'stroke', strokeLineJoin: 'round', textAlign: 'center',
  });
}
// Forma principal con el borde blanco "de sticker" y sombra suave
const deco = (o, extra = {}) => o.set({ ...C, stroke: '#ffffff', strokeWidth: 14, strokeLineJoin: 'round', shadow: shadow(), ...extra });

const BADGES = [
  { name: '¡Wow!', make: () => [
    deco(new fabric.Polygon(starPoints(14, 150, 112), { fill: '#ffd60a' })),
    new fabric.Polygon(starPoints(14, 150, 112), { ...C, fill: '', stroke: '#1d1d1d', strokeWidth: 4, strokeLineJoin: 'round', scaleX: 0.9, scaleY: 0.9 }),
    txt('¡WOW!', { size: 92, fill: '#ff2d55', stroke: '#1d1d1d', sw: 10, angle: -8 }),
  ] },
  { name: 'Jaja', make: () => [
    deco(new fabric.Rect({ width: 300, height: 130, rx: 65, ry: 65, fill: '#ff6fb5' })),
    txt('JAJA', { size: 92, fill: '#ffffff', stroke: '#c2185b', sw: 10, angle: -4 }),
  ] },
  { name: 'Te quiero', make: () => [
    deco(new fabric.Path(HEART, { fill: '#ff3b5c', scaleX: 1.15, scaleY: 1.15 })),
    txt('Te quiero', { font: 'Lobster', size: 50, fill: '#ffffff', stroke: '#9f0025', sw: 6, top: -6, angle: -6 }),
  ] },
  { name: 'Gracias', make: () => [
    deco(new fabric.Polygon([{ x: -175, y: -52 }, { x: 175, y: -52 }, { x: 140, y: 0 }, { x: 175, y: 52 }, { x: -175, y: 52 }, { x: -140, y: 0 }], { fill: '#14b8a6' })),
    txt('¡GRACIAS!', { font: 'Anton', size: 56, fill: '#ffffff', stroke: '#0f5f58', sw: 6 }),
  ] },
  { name: 'Globo', make: () => [
    deco(new fabric.Path('M -150 -10 C -150 -90 -70 -120 0 -120 C 70 -120 150 -90 150 -10 C 150 70 70 100 0 100 C -20 100 -40 98 -58 94 L -125 140 L -96 76 C -130 58 -150 28 -150 -10 Z', { fill: '#ffffff', stroke: '#1d1d1d', strokeWidth: 7 })),
    txt('¡HOLA!', { size: 84, fill: '#1d1d1d', stroke: '#ffd60a', sw: 0, top: -10 }),
  ] },
  { name: 'Estrella', make: () => [
    deco(new fabric.Polygon(starPoints(5, 160, 78), { fill: '#ffb703' })),
    txt('TOP', { font: 'Anton', size: 58, fill: '#ffffff', stroke: '#b45309', sw: 6, top: 14 }),
  ] },
  { name: 'Corazón', make: () => [
    deco(new fabric.Circle({ radius: 140, fill: '#ffe4ec' })),
    new fabric.Circle({ ...C, radius: 122, fill: '', stroke: '#ff4f7b', strokeWidth: 5, strokeDashArray: [14, 10] }),
    new fabric.Path(HEART, { ...C, top: -22, fill: '#ff4f7b', scaleX: 0.52, scaleY: 0.52 }),
    txt('AMOR', { font: 'Anton', size: 40, fill: '#ff4f7b', stroke: '#ffffff', sw: 0, top: 78 }),
  ] },
  { name: 'OK', make: () => [
    deco(new fabric.Circle({ radius: 125, fill: '#22c55e' })),
    txt('OK', { size: 140, fill: '#ffffff', stroke: '#15803d', sw: 12, angle: -6, top: 4 }),
  ] },
];

function makeBadge(b) {
  return new fabric.Group(b.make(), { erRole: 'sticker-badge', erData: { name: b.name } });
}

// ---------- herramienta ----------
export default {
  id: 'stickers', label: 'Stickers', icon: 'sticker', order: 70, title: 'Creador de stickers',

  mount(pane, editor, ui) {
    injectStyle();
    const o = state.opts;

    // --- vista previa ---
    const preview = el('div', { class: 'stk-preview' }, el('p', { class: 'stk-ph' }, 'Tu sticker aparece acá'));
    const showPreview = c => {
      preview.replaceChildren();
      if (!c) { preview.append(el('p', { class: 'stk-ph' }, 'Tu sticker aparece acá')); return; }
      const t = makeCanvas(1, 1);
      const s = Math.min(1, 220 / Math.max(c.width, c.height));
      t.width = Math.max(1, Math.round(c.width * s)); t.height = Math.max(1, Math.round(c.height * s));
      const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(c, 0, 0, t.width, t.height);
      preview.append(t);
    };

    // --- cargar foto ---
    const setSource = (canvas, label) => {
      state.source = canvas; state.sourceKey = uid('src'); state.cutout = null; state.cutoutKey = null;
      srcInfo.textContent = label;
      regenerate({ place: false });
    };
    const srcInfo = el('p', { class: 'hint' }, 'Todavía no elegiste ninguna foto.');
    const upload = ui.fileButton('Subí una foto', async files => {
      try {
        const url = await editor.toDataURL(files[0]);
        const img = await loadImage(url);
        setSource(toCanvasFit(img, 2048), `Foto: ${files[0].name}`);
      } catch (e) { console.error(e); editor.toast('No se pudo abrir la imagen', 'err'); }
    }, { primary: true });
    const useSel = ui.button('Usar la imagen seleccionada', () => {
      const img = editor.getActiveImage();
      if (!img) return editor.toast('Seleccioná una imagen del diseño');
      setSource(toCanvasFit(editor.getImageCanvas(img), 2048), 'Foto: imagen seleccionada del diseño');
    }, { block: true });

    // --- opciones ---
    const autoBox = el('input', { type: 'checkbox', checked: o.auto });
    autoBox.addEventListener('change', () => { o.auto = autoBox.checked; showShape(); regenerate(); });
    const autoLbl = el('label', { class: 'stk-check' }, autoBox, el('span', {}, 'Recortar el sujeto automáticamente'));
    const shapeRow = el('div', { class: 'stack' }, el('span', { class: 'hint' }, 'Forma si no se recorta:'),
      ui.chips([['rounded', 'Redondeada'], ['circle', 'Círculo']], o.shape, v => { o.shape = v; regenerate(); }));
    const showShape = () => { shapeRow.style.display = o.auto ? 'none' : ''; };
    showShape();
    const thick = ui.slider({ label: 'Grosor del borde', min: 0, max: 40, value: o.thickness, format: v => v + ' px',
      onInput: v => { o.thickness = v; }, onChange: () => regenerate() });
    const color = ui.color({ label: 'Color del borde', value: o.color, onInput: v => { o.color = v; }, onChange: () => regenerate() });
    const shBox = el('input', { type: 'checkbox', checked: o.shadow });
    shBox.addEventListener('change', () => { o.shadow = shBox.checked; regenerate(); });
    const rot = ui.slider({ label: 'Inclinación', min: -15, max: 15, value: o.rotation, format: v => v + '°',
      onInput: v => { o.rotation = v; }, onChange: () => regenerate() });

    // --- generar y colocar ---
    let running = null;
    async function getSubject() {
      const src = state.source;
      if (!o.auto) return shapeClip(src, o.shape);
      if (hasTransparency(src)) return src; // ya viene recortada
      if (state.cutout && state.cutoutKey === state.sourceKey) return state.cutout;
      const b = editor.busy('Recortando el sujeto…');
      try {
        const seg = await import('../ai/segment.js');
        const cut = await seg.removeBackground(src, { onProgress: (f, t) => b.update(typeof f === 'number' ? f : null, typeof t === 'string' ? t : undefined) });
        if (!cut || !cut.width) throw new Error('Recorte vacío');
        // Si el recorte quedó vacío (no encontró sujeto), usamos la foto entera
        const trimmed = trimCanvas(cut);
        if (trimmed === cut && !hasTransparency(cut)) throw new Error('Sin sujeto');
        state.cutout = cut; state.cutoutKey = state.sourceKey;
        return cut;
      } catch (e) {
        console.warn('Recorte automático no disponible:', e);
        editor.toast('No se pudo recortar solo: usé la foto con bordes redondeados. También podés subir un PNG con fondo transparente.', 'err');
        o.auto = false; autoBox.checked = false; showShape();
        return shapeClip(src, o.shape);
      } finally { b.done(); }
    }

    async function regenerate({ place = true } = {}) {
      if (!state.source) return null;
      if (running) await running.catch(() => {});
      running = (async () => {
        const subject = await getSubject();
        await nextFrame();
        state.result = buildSticker(subject, o);
        showPreview(state.result);
        // Si el último sticker colocado sigue en el lienzo, lo actualizamos en el lugar
        const obj = state.lastObj;
        if (place && obj && editor.canvas.getObjects().includes(obj)) await updatePlaced(obj, state.result);
        return state.result;
      })();
      try { return await running; } catch (e) { console.error(e); editor.toast('No se pudo generar el sticker', 'err'); return null; }
      finally { running = null; }
    }

    async function updatePlaced(obj, canvas) {
      const center = obj.getCenterPoint();
      let k = obj.scaleX; // misma escala de píxeles: el sujeto no cambia de tamaño al cambiar el borde
      await obj.setSrc(canvas.toDataURL('image/png'));
      // En un sticker de 512 lo reencuadramos para respetar el margen
      if (obj.erData?.fit) k = Math.min((editor.width - 2 * MARGIN) / obj.width, (editor.height - 2 * MARGIN) / obj.height);
      obj.set({ scaleX: k, scaleY: k, cropX: 0, cropY: 0 });
      obj.setPositionByOrigin(center, 'center', 'center');
      obj.setCoords();
      remember(obj);
      editor.canvas.requestRenderAll();
      editor.commit();
    }

    function remember(obj) {
      const sid = obj.erData?.sid || uid('stk');
      obj.set({ erData: { ...(obj.erData || {}), sid } });
      placed.set(sid, { source: state.source, sourceKey: state.sourceKey, cutout: state.cutout, cutoutKey: state.cutoutKey, opts: { ...o } });
    }

    async function place(newDesign) {
      if (!state.source) return editor.toast('Primero subí una foto o elegí una imagen');
      const res = state.result || await regenerate({ place: false });
      if (!res) return;
      const doIt = async () => {
        if (newDesign) editor.newDesign(STICKER, STICKER, null);
        const m = newDesign ? (STICKER - 2 * MARGIN) / STICKER : 0.8;
        const obj = await editor.addImage(res, { fit: 'contain', margin: m, props: { erRole: 'sticker', erData: { fit: !!newDesign } } });
        // addImage no agranda: si el sticker es chico, lo llevamos al tamaño del margen
        if (newDesign) {
          const s = Math.min((STICKER - 2 * MARGIN) / obj.width, (STICKER - 2 * MARGIN) / obj.height);
          obj.set({ scaleX: s, scaleY: s }); editor.centerObject(obj); obj.setCoords();
        }
        state.lastObj = obj;
        remember(obj);
        editor.commit();
        editor.toast('Sticker listo', 'ok');
      };
      if (newDesign && editor.canvas.getObjects().length) {
        ui.dialog('Nuevo sticker', el('p', {}, 'Esto reemplaza el diseño actual por un lienzo transparente de 512 × 512. ¿Seguimos?'), [
          { label: 'Cancelar', onClick: close => close() },
          { label: 'Sí, crear sticker', primary: true, onClick: close => { close(); doIt(); } },
        ]);
      } else await doIt();
    }

    // --- texto ---
    let font = 'Bangers';
    const caption = ui.textInput({ label: 'Texto del sticker', placeholder: 'Escribí algo corto…' });
    const addCaption = async () => {
      const text = caption.input.value.trim();
      if (!text) return editor.toast('Escribí el texto primero');
      await loadFonts();
      const W = editor.width, H = editor.height;
      const size = Math.round(Math.min(W, H) * (font === 'Anton' ? 0.11 : 0.13));
      const t = new fabric.Textbox(text, {
        width: W * 0.92, fontSize: size, fontFamily: font, fill: '#ffffff', stroke: '#000000',
        strokeWidth: Math.max(2, size * 0.16), paintFirst: 'stroke', strokeLineJoin: 'round',
        textAlign: 'center', lineHeight: 0.95, erRole: 'sticker-caption',
      });
      t.set({ left: (W - t.width) / 2, top: H - t.height - Math.max(MARGIN, H * 0.04) });
      editor.add(t);
      editor.commit();
    };

    // --- exportar ---
    const exportPNG = async () => {
      const c = editor.renderToCanvas({ transparent: true });
      const blob = await canvasToBlob(c, 'image/png');
      await editor.save(blob, 'sticker.png');
    };
    const exportWebP = async () => {
      const b = editor.busy('Preparando sticker para WhatsApp…');
      try {
        const { blob, quality } = await encodeWhatsApp(editor);
        b.done();
        if (!blob) return;
        const kb = (blob.size / 1024).toFixed(1);
        await editor.save(blob, 'sticker.webp');
        editor.toast(`WebP 512 × 512 de ${kb} KB (calidad ${Math.round(quality * 100)}%)`, blob.size < 100 * 1024 ? 'ok' : 'err');
      } catch (e) { b.done(); console.error(e); editor.toast(e.message || 'No se pudo exportar', 'err'); }
    };

    // --- galería ---
    const gallery = el('div', { class: 'grid4 stk-gallery' });
    const addBadge = async b => {
      await loadFonts();
      const g = makeBadge(b);
      const s = Math.min(editor.width, editor.height) * 0.45 / Math.max(g.width, g.height);
      g.set({ scaleX: s, scaleY: s });
      editor.centerObject(g);
      // Si ya hay insignias, la corremos un poco para que no queden encimadas
      const n = editor.canvas.getObjects().filter(x => x.erRole === 'sticker-badge').length % 6;
      const step = Math.min(editor.width, editor.height) * 0.06;
      g.set({ left: g.left + n * step, top: g.top + n * step });
      editor.add(g);
      editor.commit();
    };
    loadFonts().then(() => {
      gallery.replaceChildren(...BADGES.map(b => {
        let thumb;
        try {
          const g = makeBadge(b);
          thumb = g.toCanvasElement({ multiplier: 120 / Math.max(g.width, g.height) });
        } catch (e) { console.error(e); thumb = el('span', {}, b.name); }
        return el('button', { class: 'tile stk-tile', type: 'button', title: `Agregar "${b.name}"`, 'aria-label': `Agregar ${b.name}`, onclick: () => addBadge(b) }, thumb);
      }));
    });

    pane.append(
      ui.section('1. Elegí la foto', el('div', { class: 'stack' }, upload, useSel, srcInfo)),
      ui.section('2. Ajustá el sticker', el('div', { class: 'stack' },
        autoLbl, shapeRow, preview, thick, color,
        el('label', { class: 'stk-check' }, shBox, el('span', {}, 'Sombra suave')), rot,
        ui.hint('Si la foto ya es un PNG con fondo transparente, se usa tal cual.'))),
      ui.section('3. Colocalo', el('div', { class: 'stack' },
        ui.button('Nuevo sticker (512 × 512)', () => place(true), { primary: true, block: true }),
        ui.button('Agregar al diseño actual', () => place(false), { block: true }))),
      ui.section('Texto', el('div', { class: 'stack' }, caption,
        ui.chips([['Bangers', 'Bangers'], ['Anton', 'Anton']], font, v => { font = v; }),
        ui.button('Agregar texto abajo', addCaption, { block: true }))),
      ui.section('Descargar', el('div', { class: 'stack' },
        ui.button('Descargar sticker PNG', exportPNG, { block: true, icon: 'download' }),
        wrapBtn(ui.button('Descargar para WhatsApp (WebP 512×512)', exportWebP, { block: true, icon: 'download' })),
        ui.hint('WhatsApp pide 512 × 512 px, fondo transparente y menos de 100 KB. Dejá unos 16 px de margen.'))),
      ui.section('Insignias listas', gallery, ui.hint('Un toque y se suman al diseño. Funcionan sin foto.')),
    );

    // Para retocar un sticker ya colocado al volver a seleccionarlo
    this._select = target => {
      const info = target?.erRole === 'sticker' && placed.get(target.erData?.sid);
      if (!info) return;
      state.lastObj = target;
      if (state.sourceKey !== info.sourceKey) {
        Object.assign(state, { source: info.source, sourceKey: info.sourceKey, cutout: info.cutout, cutoutKey: info.cutoutKey });
        Object.assign(o, info.opts);
        autoBox.checked = o.auto; showShape(); shBox.checked = o.shadow;
        thick.set(o.thickness); color.set(o.color); rot.set(o.rotation);
        srcInfo.textContent = 'Editando el sticker seleccionado.';
        state.result = null;
        showPreview(null);
      }
    };
    // Acceso para pruebas automáticas
    this._api = { setSource, regenerate, place, addCaption, caption, exportWebP, exportPNG, addBadge, BADGES, state };
  },

  onSelection(target) { this._select?.(target); },
};

const wrapBtn = b => { b.classList.add('stk-wrap'); return b; };

/** Copia una imagen o canvas a un canvas, achicándolo si supera max px de lado. */
function toCanvasFit(src, max) {
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  const s = Math.min(1, max / Math.max(w, h));
  const c = makeCanvas(w * s, h * s);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** Renderiza el diseño en 512×512 transparente y baja la calidad WebP hasta quedar debajo de 100 KB. */
export async function encodeWhatsApp(editor, limit = 100 * 1024) {
  const m = STICKER / Math.max(editor.width, editor.height);
  const r = editor.renderToCanvas({ transparent: true, multiplier: Math.min(4, m * 2) });
  const out = makeCanvas(STICKER, STICKER);
  const g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  const s = Math.min(STICKER / r.width, STICKER / r.height);
  const w = r.width * s, h = r.height * s;
  g.drawImage(r, (STICKER - w) / 2, (STICKER - h) / 2, w, h);
  let blob = null, q = 0.95;
  for (; q >= 0.05; q = Math.round((q - 0.1) * 100) / 100) {
    blob = await canvasToBlob(out, 'image/webp', q);
    if (blob.type !== 'image/webp') throw new Error('Tu navegador no puede crear WebP. Probá con Chrome, Edge o Firefox.');
    if (blob.size < limit) break;
  }
  return { blob, quality: Math.max(q, 0.05) };
}

function injectStyle() {
  if (document.getElementById('st-stickers')) return;
  document.head.append(el('style', { id: 'st-stickers' }, `
    .stk-preview{display:grid;place-items:center;min-height:180px;border-radius:10px;border:1px solid var(--line);
      background:repeating-conic-gradient(#2c2c33 0 25%,#232329 0 50%) 0 0/16px 16px;padding:10px}
    .stk-preview canvas{max-width:100%;max-height:220px;display:block}
    .stk-ph{margin:0;color:var(--muted);font-size:12.5px}
    .stk-check{display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer}
    .stk-check input{width:18px;height:18px;accent-color:var(--accent);margin:0}
    .stk-gallery{gap:6px}
    .stk-wrap{white-space:normal;text-align:center;padding:8px 12px;line-height:1.25}
    .stk-tile{background:repeating-conic-gradient(#2c2c33 0 25%,#232329 0 50%) 0 0/12px 12px;padding:6px}
    .stk-tile canvas{object-fit:contain}
  `));
}
