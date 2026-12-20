// Segmentación de sujeto (quitar fondo) con U²-Net pequeño (u2netp, Apache-2.0) y ONNX Runtime Web.
// Todo corre en el dispositivo: el modelo y el wasm se cargan desde la carpeta de la app.
//
// Contrato (ver AGENTS.md):
//   getMask(source, {onProgress})          → canvas en escala de grises (blanco = sujeto), mismo tamaño que la fuente
//   removeBackground(source, {onProgress}) → canvas con el fondo transparente, mismo tamaño que la fuente
// Extras: refineMask(mask, opciones), applyMask(source, mask), maskToAlpha(mask).
// onProgress(fraccion 0..1, texto) se llama mientras se descarga el modelo y mientras corre.

const ORT_DIR = new URL('../../vendor/ort/', import.meta.url).href;
const ORT_SCRIPT = ORT_DIR + 'ort.wasm.min.js';
// El modelo se publica en base64 (texto) porque el hosting de la app no sirve archivos .onnx.
const MODEL_URL = new URL('../../models/u2netp.onnx.b64.txt', import.meta.url).href;
const SIZE = 320; // entrada del modelo: 1×3×320×320
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];
const GUIDE_SIDE = 1024; // lado máximo al que se afina el borde

let ortPromise = null;
let sessionPromise = null;

/** Carga ort.wasm.min.js una sola vez inyectando un <script>. */
function loadOrt() {
  if (window.ort?.InferenceSession) return Promise.resolve(window.ort);
  if (ortPromise) return ortPromise;
  ortPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = ORT_SCRIPT;
    s.async = true;
    s.dataset.pixelista = 'ort';
    s.onload = () => window.ort ? resolve(window.ort) : reject(new Error('ONNX Runtime no quedó disponible'));
    s.onerror = () => reject(new Error('No se pudo cargar ONNX Runtime'));
    document.head.append(s);
  }).then(ort => {
    // Sin crossOriginIsolation no hay hilos: un solo hilo y wasm desde nuestra carpeta.
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmPaths = ORT_DIR;
    ort.env.logLevel = 'error';
    return ort;
  });
  ortPromise.catch(() => { ortPromise = null; });
  return ortPromise;
}

/** Descarga el modelo informando el avance (si el servidor manda Content-Length). */
async function fetchModel(onProgress) {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const total = +res.headers.get('content-length') || 6099816;
  if (!res.body?.getReader) return decodeBase64(await res.text());
  const reader = res.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length;
    onProgress?.(Math.min(0.75, (got / total) * 0.75), `Descargando el modelo… ${Math.round(got / 1048576 * 10) / 10} MB`);
  }
  const buf = new Uint8Array(got);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.length; }
  return decodeBase64(new TextDecoder().decode(buf));
}

/** Convierte el texto base64 del modelo a bytes. */
function decodeBase64(b64) {
  const bin = atob(b64.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** Sesión de inferencia en caché (se crea una sola vez por página). */
function getSession(onProgress) {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      onProgress?.(0.02, 'Preparando el motor de IA…');
      const ort = await loadOrt();
      const model = await fetchModel(onProgress);
      onProgress?.(0.8, 'Iniciando el modelo…');
      return ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    })();
    sessionPromise.catch(() => { sessionPromise = null; }); // si falla, se puede reintentar
  }
  return sessionPromise;
}

const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const srcSize = s => [s.naturalWidth || s.width, s.naturalHeight || s.height];

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/** Achica en pasos de a la mitad para que el resultado no quede con serrucho (aprox. a Lanczos). */
function resizeTo(src, w, h) {
  let [cw, ch] = srcSize(src);
  let cur = src;
  while (cw / 2 > w && ch / 2 > h) {
    const half = makeCanvas(cw / 2, ch / 2);
    const g = half.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(cur, 0, 0, half.width, half.height);
    cur = half; cw = half.width; ch = half.height;
  }
  const out = makeCanvas(w, h);
  const g = out.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(cur, 0, 0, w, h);
  return out;
}

/** Imagen → tensor NCHW float32 normalizado como rembg (÷ máximo, luego media/desvío de ImageNet). */
function toTensorData(source) {
  const small = resizeTo(source, SIZE, SIZE);
  const px = small.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, SIZE, SIZE).data;
  let max = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i] > max) max = px[i];
    if (px[i + 1] > max) max = px[i + 1];
    if (px[i + 2] > max) max = px[i + 2];
  }
  max = max || 1;
  const n = SIZE * SIZE;
  const data = new Float32Array(3 * n);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    data[p] = (px[i] / max - MEAN[0]) / STD[0];
    data[n + p] = (px[i + 1] / max - MEAN[1]) / STD[1];
    data[2 * n + p] = (px[i + 2] / max - MEAN[2]) / STD[2];
  }
  return data;
}

function friendlyError(e) {
  const msg = String(e?.message || e || '');
  console.error('[segment]', e);
  let text = 'No se pudo quitar el fondo.';
  if (/HTTP|fetch|Failed to fetch|NetworkError|load/i.test(msg)) text = 'No se pudo cargar el modelo de IA. Revisá la conexión y probá de nuevo.';
  else if (/wasm|WebAssembly|CompileError|memory/i.test(msg)) text = 'Este navegador no pudo iniciar el motor de IA (WebAssembly). Probá con otro navegador o cerrá otras pestañas.';
  const err = new Error(text);
  err.cause = e;
  return err;
}

/**
 * Máscara del sujeto: canvas opaco en escala de grises del tamaño de la fuente (blanco = sujeto).
 * @param {HTMLCanvasElement|HTMLImageElement} source
 * @param {{onProgress?:Function, guided?:boolean}} opciones  guided: afina el borde con la foto (por defecto sí)
 */
export async function getMask(source, { onProgress, guided = true } = {}) {
  const [w, h] = srcSize(source);
  if (!w || !h) throw new Error('La imagen está vacía');
  let session;
  try { session = await getSession(onProgress); } catch (e) { throw friendlyError(e); }
  try {
    onProgress?.(0.85, 'Buscando el sujeto…');
    await nextFrame(); // deja pintar el aviso antes del cálculo pesado
    const ort = window.ort;
    const input = new ort.Tensor('float32', toTensorData(source), [1, 3, SIZE, SIZE]);
    const out = await session.run({ [session.inputNames[0]]: input });
    const pred = out[session.outputNames[0]].data; // d0 (ya pasa por sigmoide)
    // Normalización mín-máx como rembg
    let mi = Infinity, ma = -Infinity;
    for (let i = 0; i < pred.length; i++) { const v = pred[i]; if (v < mi) mi = v; if (v > ma) ma = v; }
    const range = ma - mi || 1;
    const small = makeCanvas(SIZE, SIZE);
    const g = small.getContext('2d');
    const img = g.createImageData(SIZE, SIZE);
    for (let p = 0, i = 0; p < pred.length; p++, i += 4) {
      const v = Math.round(((pred[p] - mi) / range) * 255);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    onProgress?.(0.95, 'Recortando…');
    // Volver al tamaño original con suavizado; el filtro guiado pega el borde a los bordes reales de la foto
    let up = small;
    if (guided) {
      const s = Math.min(1, GUIDE_SIDE / Math.max(w, h));
      const gw = Math.max(1, Math.round(w * s)), gh = Math.max(1, Math.round(h * s));
      up = guidedFilter(resizeTo(small, gw, gh), resizeTo(source, gw, gh), Math.max(2, Math.round(Math.max(gw, gh) / 170)), 1e-3);
    }
    const mask = makeCanvas(w, h);
    const mg = mask.getContext('2d');
    mg.imageSmoothingEnabled = true; mg.imageSmoothingQuality = 'high';
    mg.drawImage(up, 0, 0, w, h);
    onProgress?.(1, 'Listo');
    return mask;
  } catch (e) { throw friendlyError(e); }
}

/** Convierte una máscara gris (opaca) en una máscara de alfa (blanca, alfa = gris). */
export function maskToAlpha(mask, w, h) {
  w = w || mask.width; h = h || mask.height;
  const c = makeCanvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(mask, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h);
  const a = d.data;
  for (let i = 0; i < a.length; i += 4) { a[i + 3] = a[i]; a[i] = a[i + 1] = a[i + 2] = 255; }
  g.putImageData(d, 0, 0);
  return c;
}

/** Aplica una máscara (de cualquier tamaño, se estira) a la fuente: devuelve canvas con transparencia. */
export function applyMask(source, mask) {
  const [w, h] = srcSize(source);
  const out = makeCanvas(w, h);
  const g = out.getContext('2d');
  g.drawImage(source, 0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(maskToAlpha(mask, w, h), 0, 0);
  g.globalCompositeOperation = 'source-over';
  return out;
}

/** Quita el fondo: canvas del tamaño de la fuente con el fondo transparente. */
export async function removeBackground(source, { onProgress } = {}) {
  const mask = await getMask(source, { onProgress });
  return applyMask(source, mask);
}

// ---------- refinado de la máscara ----------

/** Promedio en ventana cuadrada (2r+1)² con sumas acumuladas, O(n). */
function boxMean(a, w, h, r) {
  const tmp = new Float32Array(a.length), out = new Float32Array(a.length);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0, cnt = 0;
    for (let x = 0; x <= Math.min(r, w - 1); x++) { sum += a[row + x]; cnt++; }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / cnt;
      const add = x + r + 1, rem = x - r;
      if (add < w) { sum += a[row + add]; cnt++; }
      if (rem >= 0) { sum -= a[row + rem]; cnt--; }
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0, cnt = 0;
    for (let y = 0; y <= Math.min(r, h - 1); y++) { sum += tmp[y * w + x]; cnt++; }
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / cnt;
      const add = y + r + 1, rem = y - r;
      if (add < h) { sum += tmp[add * w + x]; cnt++; }
      if (rem >= 0) { sum -= tmp[rem * w + x]; cnt--; }
    }
  }
  return out;
}

/** Filtro guiado (He et al.): ajusta la máscara p a los bordes de la imagen guía (en grises). */
function guidedFilter(maskCanvas, guideCanvas, r, eps) {
  const w = maskCanvas.width, h = maskCanvas.height, n = w * h;
  const pm = maskCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const gd = guideCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const I = new Float32Array(n), p = new Float32Array(n), II = new Float32Array(n), Ip = new Float32Array(n);
  for (let k = 0, i = 0; k < n; k++, i += 4) {
    const v = (gd[i] * 0.299 + gd[i + 1] * 0.587 + gd[i + 2] * 0.114) / 255;
    I[k] = v; p[k] = pm[i] / 255; II[k] = v * v; Ip[k] = v * p[k];
  }
  const mI = boxMean(I, w, h, r), mp = boxMean(p, w, h, r), mII = boxMean(II, w, h, r), mIp = boxMean(Ip, w, h, r);
  const A = new Float32Array(n), B = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const varI = mII[k] - mI[k] * mI[k], cov = mIp[k] - mI[k] * mp[k];
    A[k] = cov / (varI + eps); B[k] = mp[k] - A[k] * mI[k];
  }
  const mA = boxMean(A, w, h, r), mB = boxMean(B, w, h, r);
  const out = makeCanvas(w, h);
  const g = out.getContext('2d');
  const img = g.createImageData(w, h);
  for (let k = 0, i = 0; k < n; k++, i += 4) {
    const q = Math.max(0, Math.min(1, mA[k] * I[k] + mB[k]));
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(q * 255); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return out;
}

/** Máximo (dilatar) o mínimo (erosionar) en una dirección, O(n) con el algoritmo de van Herk/Gil-Werman. */
function minMax1D(src, dst, w, h, r, horizontal, isMax) {
  const len = horizontal ? w : h, lines = horizontal ? h : w;
  const size = 2 * r + 1;
  const pad = len + 2 * r;
  const g = new Uint8Array(pad), hh = new Uint8Array(pad), line = new Uint8Array(pad);
  const fill = isMax ? 0 : 255;
  const op = isMax ? (a, b) => (a > b ? a : b) : (a, b) => (a < b ? a : b);
  for (let l = 0; l < lines; l++) {
    line.fill(fill);
    for (let i = 0; i < len; i++) line[i + r] = src[horizontal ? l * w + i : i * w + l];
    for (let i = 0; i < pad; i++) g[i] = i % size === 0 ? line[i] : op(g[i - 1], line[i]);
    for (let i = pad - 1; i >= 0; i--) hh[i] = (i === pad - 1 || (i + 1) % size === 0) ? line[i] : op(hh[i + 1], line[i]);
    for (let i = 0; i < len; i++) {
      // ventana [i, i + 2r] en coordenadas con relleno
      const v = op(hh[i], g[Math.min(pad - 1, i + 2 * r)]);
      dst[horizontal ? l * w + i : i * w + l] = v;
    }
  }
}

/** Desenfoque de caja separable (3 pasadas ≈ gaussiano). */
function boxBlur(a, w, h, r) {
  if (r < 1) return a;
  const tmp = new Float32Array(a.length);
  const pass = (src, dst, horizontal) => {
    const len = horizontal ? w : h, lines = horizontal ? h : w;
    const inv = 1 / (2 * r + 1);
    for (let l = 0; l < lines; l++) {
      const at = i => src[horizontal ? l * w + Math.min(len - 1, Math.max(0, i)) : Math.min(len - 1, Math.max(0, i)) * w + l];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < len; i++) {
        dst[horizontal ? l * w + i : i * w + l] = sum * inv;
        sum += at(i + r + 1) - at(i - r);
      }
    }
  };
  const f = Float32Array.from(a);
  for (let k = 0; k < 3; k++) { pass(f, tmp, true); pass(tmp, f, false); }
  return f;
}

/**
 * Refina una máscara gris. Devuelve un canvas nuevo del mismo tamaño.
 * @param {HTMLCanvasElement} mask
 * @param {{threshold?:number, expand?:number, feather?:number}} o
 *   threshold 0..1: lo que está por debajo pasa a transparente (limpia halos); 0 = sin cambio.
 *   expand: píxeles (en la escala de la máscara) para agrandar (+) o achicar (−) el borde.
 *   feather: radio de suavizado del borde en píxeles.
 */
export function refineMask(mask, { threshold = 0, expand = 0, feather = 0 } = {}) {
  const w = mask.width, h = mask.height;
  const g0 = mask.getContext('2d', { willReadFrequently: true });
  const d = g0.getImageData(0, 0, w, h);
  let a = new Uint8Array(w * h);
  for (let p = 0, i = 0; p < a.length; p++, i += 4) a[p] = d.data[i];
  // Umbral: corta lo tenue y reestira el resto
  if (threshold > 0) {
    const t = Math.min(0.98, threshold) * 255, k = 255 / (255 - t);
    for (let p = 0; p < a.length; p++) a[p] = a[p] <= t ? 0 : Math.min(255, Math.round((a[p] - t) * k));
  }
  // Agrandar / achicar
  const r = Math.round(Math.abs(expand));
  if (r >= 1) {
    const tmp = new Uint8Array(a.length), out = new Uint8Array(a.length);
    minMax1D(a, tmp, w, h, r, true, expand > 0);
    minMax1D(tmp, out, w, h, r, false, expand > 0);
    a = out;
  }
  // Suavizar
  let f = a;
  const fr = Math.round(feather / 2); // 3 pasadas de caja ≈ radio total feather·1.5
  if (fr >= 1) f = boxBlur(a, w, h, fr);
  for (let p = 0, i = 0; p < f.length; p++, i += 4) {
    const v = f[p] | 0;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
  }
  const out = makeCanvas(w, h);
  out.getContext('2d').putImageData(d, 0, 0);
  return out;
}

/** Desenfoca una imagen (para "fondo desenfocado"): achica, desenfoca y devuelve un canvas chico. */
export function blurImage(source, strength = 20, maxSide = 480) {
  const [w, h] = srcSize(source);
  const s = Math.min(1, maxSide / Math.max(w, h));
  const small = resizeTo(source, Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
  const sw = small.width, sh = small.height;
  const g = small.getContext('2d', { willReadFrequently: true });
  const d = g.getImageData(0, 0, sw, sh);
  const r = Math.max(1, Math.round(strength * s / 2));
  const chan = new Float32Array(sw * sh);
  for (let c = 0; c < 3; c++) {
    for (let p = 0; p < chan.length; p++) chan[p] = d.data[p * 4 + c];
    const b = boxBlur(chan, sw, sh, r);
    for (let p = 0; p < chan.length; p++) d.data[p * 4 + c] = b[p];
  }
  for (let p = 0; p < chan.length; p++) d.data[p * 4 + 3] = 255;
  g.putImageData(d, 0, 0);
  return small;
}

/** Indica si el modelo ya está cargado (para avisar que la primera vez tarda más). */
export const isModelReady = () => !!sessionPromise;
