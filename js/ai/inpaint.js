// Borrado de objetos ("relleno según contenido") sin modelo de IA.
// Contrato compartido: inpaint(imageCanvas, maskCanvas, {onProgress}) → HTMLCanvasElement (mismo tamaño).
// La máscara marca el hueco con píxeles claros y opacos (blanco sobre negro o sobre transparente).
// Si más adelante se suma un modelo (p. ej. LaMa), se puede enchufar acá sin cambiar el contrato.
import { inpaintCore, distanceToMask } from './inpaint-worker.js';

const MAX_SIDE = 1100;   // lado máximo de la zona que se procesa (si es más grande, se achica)
const DILATE = 4;        // píxeles extra alrededor de la marca (evita halos del objeto borrado)

/** Convierte la máscara (cualquier tamaño) a 0/1 del tamaño de la imagen. */
function readMask(maskCanvas, W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(maskCanvas, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  const m = new Uint8Array(W * H);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let i = 0, p = 0; p < m.length; i += 4, p++) {
    if (d[i + 3] > 16 && Math.max(d[i], d[i + 1], d[i + 2]) > 127) {
      m[p] = 1; const x = p % W, y = (p / W) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return { m, box: x1 < 0 ? null : { x0, y0, x1, y1 } };
}

/** Corre el algoritmo en un Web Worker; devuelve null si el worker no está disponible. */
function runInWorker(payload, onProgress) {
  return new Promise((resolve, reject) => {
    let w;
    try { w = new Worker(new URL('./inpaint-worker.js', import.meta.url), { type: 'module' }); }
    catch { resolve(null); return; }
    let started = false;
    w.onmessage = e => {
      const msg = e.data; started = true;
      if (msg.type === 'progress') onProgress?.(msg.value);
      else if (msg.type === 'done') { w.terminate(); resolve(msg.result); }
      else if (msg.type === 'error') { w.terminate(); reject(new Error(msg.message)); }
    };
    w.onerror = e => { e.preventDefault?.(); w.terminate(); if (!started) resolve(null); else reject(new Error('Falló el proceso de borrado')); };
    w.postMessage(payload);
  });
}

export async function inpaint(imageCanvas, maskCanvas, { onProgress } = {}) {
  const W = imageCanvas.width, H = imageCanvas.height;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const og = out.getContext('2d', { willReadFrequently: true });
  og.drawImage(imageCanvas, 0, 0);
  const { m, box } = readMask(maskCanvas, W, H);
  if (!box) return out;

  // Zona de trabajo: el rectángulo de la marca más un margen generoso (de ahí salen las texturas).
  const mw = box.x1 - box.x0 + 1, mh = box.y1 - box.y0 + 1;
  const margin = Math.round(Math.max(24, Math.min(Math.max(mw, mh) * 1.0, 600)));
  const rx = Math.max(0, box.x0 - margin), ry = Math.max(0, box.y0 - margin);
  const rw = Math.min(W, box.x1 + margin + 1) - rx, rh = Math.min(H, box.y1 + margin + 1) - ry;
  const region = og.getImageData(rx, ry, rw, rh);
  const rmask = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++) rmask.set(m.subarray((ry + y) * W + rx, (ry + y) * W + rx + rw), y * rw);

  // Si la zona es enorme, se procesa achicada y después se agranda (más rápido, algo más suave).
  const s = Math.min(1, MAX_SIDE / Math.max(rw, rh));
  let payload;
  if (s < 1) {
    const sw = Math.max(1, Math.round(rw * s)), sh = Math.max(1, Math.round(rh * s));
    const a = document.createElement('canvas'); a.width = rw; a.height = rh; a.getContext('2d').putImageData(region, 0, 0);
    const b = document.createElement('canvas'); b.width = sw; b.height = sh;
    const bg = b.getContext('2d', { willReadFrequently: true }); bg.drawImage(a, 0, 0, sw, sh);
    const small = bg.getImageData(0, 0, sw, sh).data;
    // máscara achicada: hueco si cualquier píxel original lo era
    const sm = new Uint8Array(sw * sh);
    for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) if (rmask[y * rw + x]) sm[Math.min(sh - 1, (y * s) | 0) * sw + Math.min(sw - 1, (x * s) | 0)] = 1;
    payload = { width: sw, height: sh, data: small, mask: sm, dilate: Math.ceil(DILATE * s) + 1 };
  } else {
    payload = { width: rw, height: rh, data: region.data, mask: rmask, dilate: DILATE };
  }

  const t0 = performance.now();
  let result = await runInWorker(payload, onProgress);
  if (!result) {
    // Plan B: mismo algoritmo en el hilo principal, cediendo el control entre pasos.
    result = await inpaintCore(payload, { onProgress, pause: () => new Promise(r => setTimeout(r, 0)) });
  }
  onProgress?.(1);
  inpaint.lastTime = Math.round(performance.now() - t0);

  // Resultado al tamaño de la zona.
  let filled;
  if (s < 1) {
    const b = document.createElement('canvas'); b.width = payload.width; b.height = payload.height;
    b.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(result.buffer), payload.width, payload.height), 0, 0);
    const a = document.createElement('canvas'); a.width = rw; a.height = rh;
    const ag = a.getContext('2d', { willReadFrequently: true });
    ag.imageSmoothingQuality = 'high'; ag.drawImage(b, 0, 0, rw, rh);
    filled = ag.getImageData(0, 0, rw, rh).data;
  } else filled = result;

  // Mezcla con borde suave: adentro de la marca se usa el relleno, y se funde hacia afuera en DILATE px.
  const dist = distanceToMask(rmask, rw, rh);
  const o = region.data;
  for (let p = 0, i = 0; p < rmask.length; p++, i += 4) {
    const d = dist[p];
    if (d > DILATE) continue;
    const a = d <= 1 ? 1 : Math.max(0, 1 - (d - 1) / (DILATE - 0.5));
    o[i] = o[i] + (filled[i] - o[i]) * a;
    o[i + 1] = o[i + 1] + (filled[i + 1] - o[i + 1]) * a;
    o[i + 2] = o[i + 2] + (filled[i + 2] - o[i + 2]) * a;
    o[i + 3] = o[i + 3] + (filled[i + 3] - o[i + 3]) * a;
  }
  og.putImageData(region, rx, ry);
  return out;
}
