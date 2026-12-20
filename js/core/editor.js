// Núcleo del editor: lienzo Fabric, tamaño del diseño, zoom, historial, imágenes y exportación.
// Todos los módulos (js/tools/*.js) trabajan a través de este objeto.
import { fileToDataURL, loadImage, canvasToBlob, debounce } from './util.js';

const fabric = window.fabric;

/** Propiedades extra que se guardan con cada objeto (historial y autoguardado). */
export const CUSTOM_PROPS = ['id', 'erRole', 'erData', 'selectable', 'evented', 'hasControls',
  'lockMovementX', 'lockMovementY', 'lockScalingX', 'lockScalingY', 'lockRotation', 'excludeFromExport'];

const MAX_HISTORY = 60;

/** Huella barata de un estado: acorta las cadenas largas (imágenes en dataURL) para comparar rápido. */
function fingerprint(snap) {
  return JSON.stringify(snap, (k, v) => (typeof v === 'string' && v.length > 256 ? v.length + ':' + v.slice(-96) : v));
}

class Editor extends EventTarget {
  fabric = fabric;
  canvas = null;
  width = 1080;
  height = 1080;
  zoom = 1;
  autoFit = true;
  #undo = [];
  #redo = [];
  #suspend = 0;
  #current = null;
  #stage = null;

  init(canvasEl, stageEl) {
    this.#stage = stageEl;
    this.canvas = new fabric.Canvas(canvasEl, {
      preserveObjectStacking: true,
      backgroundColor: '#ffffff',
      selectionColor: 'rgba(255,79,123,.12)',
      selectionBorderColor: '#ff4f7b',
      fireRightClick: false,
    });
    // Estilo de controles
    fabric.InteractiveFabricObject.ownDefaults = {
      ...fabric.InteractiveFabricObject.ownDefaults,
      borderColor: '#ff4f7b', cornerColor: '#ffffff', cornerStrokeColor: '#ff4f7b',
      cornerStyle: 'circle', transparentCorners: false, cornerSize: 12, borderScaleFactor: 1.5, padding: 2,
    };
    const c = this.canvas;
    const autoCommit = () => { if (!this.#suspend) this.commit(); };
    c.on('object:modified', autoCommit);
    c.on('object:added', e => { if (!e.target?.excludeFromHistory) autoCommit(); });
    c.on('object:removed', e => { if (!e.target?.excludeFromHistory) autoCommit(); });
    c.on('text:editing:exited', autoCommit);
    const sel = () => this.emit('selection', { target: c.getActiveObject() || null });
    c.on('selection:created', sel); c.on('selection:updated', sel); c.on('selection:cleared', sel);
    new ResizeObserver(debounce(() => { if (this.autoFit) this.fit(); }, 60)).observe(stageEl);
    this.#current = this.serialize();
    this.#applySize();
    this.fit();
    return this;
  }

  // ---------- eventos ----------
  /** Eventos: 'change' (tras cada cambio guardado), 'selection', 'size', 'zoom', 'history', 'tool' */
  on(type, fn) { const h = e => fn(e.detail); this.addEventListener(type, h); return () => this.removeEventListener(type, h); }
  emit(type, detail = {}) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  // ---------- tamaño y zoom ----------
  /** Empieza un diseño en blanco. background: color CSS o null (transparente). */
  newDesign(w, h, background = '#ffffff') {
    this.batch(() => {
      this.canvas.clear();
      this.canvas.backgroundColor = background || '';
      this.width = Math.round(w); this.height = Math.round(h);
      this.#applySize();
    });
    this.#undo = []; this.#redo = [];
    this.#current = this.serialize();
    this.fit();
    this.emit('history', this.historyState());
    this.emit('change', { reason: 'new' });
  }

  /** Cambia el tamaño del diseño sin borrar objetos (opcionalmente reescala el contenido). */
  resize(w, h, { scaleContent = false } = {}) {
    const sx = w / this.width, sy = h / this.height;
    this.batch(() => {
      if (scaleContent) {
        const s = Math.min(sx, sy);
        for (const o of this.canvas.getObjects()) {
          o.set({ left: o.left * sx, top: o.top * sy, scaleX: o.scaleX * s, scaleY: o.scaleY * s }); o.setCoords();
        }
      }
      this.width = Math.round(w); this.height = Math.round(h);
      this.#applySize();
    });
    this.fit();
    this.commit();
  }

  #applySize() {
    this.canvas.setDimensions({ width: this.width * this.zoom, height: this.height * this.zoom });
    this.canvas.setZoom(this.zoom);
    this.canvas.requestRenderAll();
    this.emit('size', { width: this.width, height: this.height });
  }

  setZoom(z) {
    this.zoom = Math.min(8, Math.max(0.05, z));
    this.#applySize();
    this.emit('zoom', { zoom: this.zoom });
  }

  /** Ajusta el zoom para que el diseño entre en el área visible. */
  fit() {
    const st = this.#stage; if (!st) return;
    const pad = window.innerWidth < 720 ? 28 : 64;
    const z = Math.min((st.clientWidth - pad) / this.width, (st.clientHeight - pad) / this.height, 1);
    this.autoFit = true;
    this.setZoom(z > 0 ? z : 1);
  }

  setBackground(color) {
    this.canvas.backgroundColor = color || '';
    this.canvas.requestRenderAll();
    this.commit();
  }

  get background() { return this.canvas.backgroundColor || null; }

  // ---------- historial ----------
  /** Agrupa cambios: no guarda pasos intermedios. Llamar a commit() después si corresponde. */
  batch(fn) {
    this.#suspend++;
    try { return fn(); } finally { this.#suspend--; }
  }
  async batchAsync(fn) {
    this.#suspend++;
    try { return await fn(); } finally { this.#suspend--; }
  }

  /** Guarda un paso en el historial (llamarlo después de cambiar propiedades a mano). */
  commit() {
    if (this.#suspend) return;
    const snap = this.serialize();
    if (this.#current && fingerprint(snap) === fingerprint(this.#current)) return;
    if (this.#current) this.#undo.push(this.#current);
    if (this.#undo.length > MAX_HISTORY) this.#undo.shift();
    this.#redo = [];
    this.#current = snap;
    this.emit('history', this.historyState());
    this.emit('change', { reason: 'commit' });
  }

  historyState() { return { canUndo: this.#undo.length > 0, canRedo: this.#redo.length > 0 }; }

  async undo() {
    if (!this.#undo.length) return;
    this.#redo.push(this.#current);
    this.#current = this.#undo.pop();
    await this.load(this.#current, { keepHistory: true });
  }

  async redo() {
    if (!this.#redo.length) return;
    this.#undo.push(this.#current);
    this.#current = this.#redo.pop();
    await this.load(this.#current, { keepHistory: true });
  }

  serialize() {
    const c = this.canvas;
    return {
      v: 1, width: this.width, height: this.height,
      background: c.backgroundColor || null,
      objects: c.toObject(CUSTOM_PROPS).objects.filter(o => !o.excludeFromExport || o.erRole),
    };
  }

  /** Carga un diseño serializado. Por defecto reinicia el historial. */
  async load(data, { keepHistory = false } = {}) {
    await this.batchAsync(async () => {
      this.width = data.width; this.height = data.height;
      await this.canvas.loadFromJSON({ objects: data.objects || [], background: data.background || '' });
      this.canvas.backgroundColor = data.background || '';
      this.#applySize();
    });
    if (!keepHistory) { this.#undo = []; this.#redo = []; this.#current = this.serialize(); }
    this.canvas.discardActiveObject();
    this.canvas.requestRenderAll();
    if (this.autoFit) this.fit();
    this.emit('history', this.historyState());
    this.emit('change', { reason: keepHistory ? 'history' : 'load' });
    this.emit('selection', { target: null });
  }

  // ---------- objetos e imágenes ----------
  getActive() { return this.canvas.getActiveObject() || null; }

  /** Imagen seleccionada, o la única imagen del diseño si no hay selección. */
  getActiveImage() {
    const a = this.getActive();
    if (a && a.type === 'image') return a;
    const imgs = this.canvas.getObjects().filter(o => o.type === 'image' && o.selectable !== false);
    return !a && imgs.length === 1 ? imgs[0] : null;
  }

  /** Agrega un objeto Fabric centrado (si no tiene posición) y lo selecciona. */
  add(obj, { select = true, center = false } = {}) {
    if (center) this.#center(obj);
    this.canvas.add(obj);
    if (select) this.canvas.setActiveObject(obj);
    this.canvas.requestRenderAll();
    return obj;
  }

  #center(obj) {
    const w = obj.getScaledWidth(), h = obj.getScaledHeight();
    obj.set({ left: (this.width - w) / 2, top: (this.height - h) / 2 }); obj.setCoords();
  }
  centerObject(obj) { this.#center(obj); this.canvas.requestRenderAll(); }

  /**
   * Agrega una imagen desde File, Blob, dataURL, HTMLCanvasElement o HTMLImageElement.
   * fit: 'contain' (entra en el diseño con margen), 'cover' (lo cubre), 'none' (tamaño real).
   */
  async addImage(src, { fit = 'contain', margin = 0.9, select = true, props = {} } = {}) {
    const url = await this.toDataURL(src);
    const img = await fabric.FabricImage.fromURL(url);
    const iw = img.width, ih = img.height;
    let s = 1;
    if (fit === 'contain') s = Math.min(1, Math.min(this.width * margin / iw, this.height * margin / ih));
    if (fit === 'cover') s = Math.max(this.width / iw, this.height / ih);
    img.set({ scaleX: s, scaleY: s, ...props });
    if (props.left == null) this.#center(img);
    return this.add(img, { select });
  }

  /** Reemplaza el contenido (bitmap) de una imagen manteniendo posición, escala visual y filtros. */
  async replaceImageElement(imgObj, src, { keepFilters = true, keepCrop = false } = {}) {
    const url = await this.toDataURL(src);
    const el = await loadImage(url);
    const visW = imgObj.getScaledWidth(), visH = imgObj.getScaledHeight();
    const center = imgObj.getCenterPoint();
    const crop = { cropX: imgObj.cropX, cropY: imgObj.cropY, width: imgObj.width, height: imgObj.height };
    await imgObj.setSrc(url);
    if (keepCrop) imgObj.set({ ...crop, scaleX: visW / crop.width, scaleY: visH / crop.height });
    else imgObj.set({ scaleX: visW / el.naturalWidth, scaleY: visH / el.naturalHeight, cropX: 0, cropY: 0 });
    imgObj.setPositionByOrigin(center, 'center', 'center');
    if (keepFilters && imgObj.filters?.length) imgObj.applyFilters();
    imgObj.setCoords();
    this.canvas.requestRenderAll();
    this.commit();
    return imgObj;
  }

  /** Convierte cualquier fuente de imagen a dataURL (los File se achican a 4096 px). */
  async toDataURL(src) {
    if (typeof src === 'string') return src;
    if (src instanceof Blob) return fileToDataURL(src);
    if (src instanceof HTMLCanvasElement) return src.toDataURL('image/png');
    if (src instanceof HTMLImageElement) { const c = document.createElement('canvas'); c.width = src.naturalWidth; c.height = src.naturalHeight; c.getContext('2d').drawImage(src, 0, 0); return c.toDataURL('image/png'); }
    throw new Error('Formato de imagen no soportado');
  }

  /** Bitmap original (sin filtros) de un objeto imagen, como canvas del tamaño real. */
  getImageCanvas(imgObj, { withFilters = false } = {}) {
    const src = withFilters ? (imgObj.getElement()) : (imgObj.getOriginalElement?.() || imgObj._originalElement || imgObj.getElement());
    const c = document.createElement('canvas');
    c.width = src.naturalWidth || src.width; c.height = src.naturalHeight || src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }

  deleteSelection() {
    const objs = this.canvas.getActiveObjects();
    if (!objs.length) return;
    this.batch(() => { objs.forEach(o => this.canvas.remove(o)); this.canvas.discardActiveObject(); });
    this.canvas.requestRenderAll();
    this.commit();
  }

  async duplicateSelection() {
    const a = this.getActive(); if (!a) return;
    const clone = await a.clone(CUSTOM_PROPS);
    clone.set({ left: a.left + 24, top: a.top + 24 });
    if (clone.type === 'activeselection') {
      clone.canvas = this.canvas;
      this.batch(() => clone.forEachObject(o => this.canvas.add(o)));
      clone.setCoords();
      this.canvas.setActiveObject(clone);
      this.commit();
    } else this.add(clone);
  }

  // ---------- exportación ----------
  /** Dibuja el diseño completo a su tamaño real (× multiplier) en un canvas, sin controles de selección. */
  renderToCanvas({ multiplier = 1, transparent } = {}) {
    const c = this.canvas;
    const bg = c.backgroundColor;
    if (transparent) c.backgroundColor = '';
    const active = c.getActiveObject();
    const hidden = c.getObjects().filter(o => o.excludeFromExport && o.visible);
    hidden.forEach(o => (o.visible = false));
    const out = c.toCanvasElement(multiplier / this.zoom);
    hidden.forEach(o => (o.visible = true));
    c.backgroundColor = bg;
    if (active) c.setActiveObject(active);
    c.requestRenderAll();
    return out;
  }

  /** format: 'png' | 'jpeg' | 'webp'. JPG siempre con fondo blanco si el diseño es transparente. */
  async exportBlob({ format = 'png', quality = 0.92, multiplier = 1 } = {}) {
    let canvas = this.renderToCanvas({ multiplier });
    if (format === 'jpeg') {
      const flat = document.createElement('canvas'); flat.width = canvas.width; flat.height = canvas.height;
      const g = flat.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, flat.width, flat.height); g.drawImage(canvas, 0, 0);
      canvas = flat;
    }
    return canvasToBlob(canvas, 'image/' + format, quality);
  }

  /** Guarda un archivo en el equipo. Usa la función de descargas de Claude; si no está, un enlace normal. */
  async save(data, filename) {
    try {
      const dl = await Promise.race([window.claude?.use?.('downloads'), new Promise(r => setTimeout(() => r(undefined), 4000))]);
      if (dl) { await dl.save({ filename, data }); this.toast('Archivo guardado', 'ok'); return true; }
    } catch (e) {
      if (e?.code === 'declined') { this.toast('Descarga cancelada'); return false; }
      if (e?.code === 'rate_limited') { this.toast('Esperá un momento y probá de nuevo', 'err'); return false; }
      if (e?.code && !['unavailable', 'not_granted', 'capability_disabled', 'capability_removed'].includes(e.code)) {
        this.toast('No se pudo guardar el archivo', 'err'); return false;
      }
    }
    try {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      return true;
    } catch { this.toast('No se pudo guardar el archivo', 'err'); return false; }
  }

  // ---------- avisos ----------
  toast(msg, kind = '') {
    const box = document.getElementById('toasts'); if (!box) return;
    const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg;
    box.append(t); setTimeout(() => t.remove(), 3200);
  }

  /** Muestra una pantalla de espera. Devuelve {update(fraccion, texto), done()}. */
  busy(label = 'Procesando…') {
    const b = document.getElementById('busy'), l = document.getElementById('busy-label'), bar = document.getElementById('busy-bar');
    l.textContent = label; bar.style.width = '0%'; b.hidden = false;
    return {
      update(f, text) { if (text) l.textContent = text; if (f != null) bar.style.width = Math.round(f * 100) + '%'; },
      done() { b.hidden = true; },
    };
  }
}

export const editor = new Editor();
