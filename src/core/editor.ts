// Núcleo del editor: lienzo Fabric, tamaño del diseño, zoom, historial, imágenes y exportación.
// Las herramientas (src/features/*) trabajan a través de este objeto único: `editor`.
import * as fabric from 'fabric';
import type { FabricImage, FabricObject, TFiller } from 'fabric';
import { History } from './history';
import { adaptBox } from './resize';
import { snapBox } from './snap';
import { uiActions, useUI } from './store';
import type { DesignData, ImageFormat, PxObject } from './types';
import { canvasToBlob, createCanvas, ctx2d, debounce, fileToDataURL, loadImage } from './util';

/** Propiedades extra que se guardan con cada objeto. */
export const CUSTOM_PROPS = [
  'id',
  'erRole',
  'erData',
  'selectable',
  'evented',
  'hasControls',
  'lockMovementX',
  'lockMovementY',
  'lockScalingX',
  'lockScalingY',
  'lockRotation',
  'excludeFromExport',
];

export type ImageSource = string | Blob | HTMLCanvasElement | HTMLImageElement;

type EditorEvent = 'change' | 'selection' | 'object-added';
type ChangeReason = 'new' | 'commit' | 'history' | 'load';

class Editor {
  readonly fabric = fabric;
  private _canvas: fabric.Canvas | null = null;
  width = 1080;
  height = 1080;
  zoom = 1;
  autoFit = true;
  private history = new History<DesignData>(emptyDesign(1080, 1080));
  private suspend = 0;
  /** Deshacer/rehacer en cola: cada restauración espera a la anterior (si no, dos clics rápidos se pisan). */
  private historyQueue: Promise<void> = Promise.resolve();
  /** Objetos copiados con Ctrl+C (como JSON, para pegarlos aunque cambie el diseño). */
  private clipboard: Record<string, unknown>[] = [];
  private stage: HTMLElement | null = null;
  private listeners = new Map<EditorEvent, Set<(detail: unknown) => void>>();

  get canvas(): fabric.Canvas {
    if (!this._canvas) throw new Error('El editor todavía no está montado');
    return this._canvas;
  }
  get mounted(): boolean {
    return this._canvas !== null;
  }

  /** Monta el lienzo en el contenedor. Es idempotente (React puede llamar dos veces). */
  mount(container: HTMLElement, stage: HTMLElement): void {
    if (this._canvas) return;
    this.stage = stage;
    const el = document.createElement('canvas');
    container.append(el);
    fabric.InteractiveFabricObject.ownDefaults = {
      ...fabric.InteractiveFabricObject.ownDefaults,
      borderColor: '#ff4f7b',
      cornerColor: '#ffffff',
      cornerStrokeColor: '#ff4f7b',
      cornerStyle: 'circle',
      transparentCorners: false,
      cornerSize: 12,
      borderScaleFactor: 1.5,
      padding: 2,
    };
    const c = new fabric.Canvas(el, {
      preserveObjectStacking: true,
      backgroundColor: '#ffffff',
      selectionColor: 'rgba(255,79,123,.12)',
      selectionBorderColor: '#ff4f7b',
    });
    this._canvas = c;
    const autoCommit = () => {
      if (!this.suspend) this.commit();
    };
    c.on('object:modified', () => {
      autoCommit();
      this.bumpSelection();
    });
    c.on('object:added', (e) => {
      const t = e.target as PxObject | undefined;
      if (t?.excludeFromHistory) return;
      this.emit('object-added', t);
      autoCommit();
    });
    c.on('object:removed', (e) => {
      if (!(e.target as PxObject | undefined)?.excludeFromHistory) autoCommit();
    });
    c.on('text:editing:exited', autoCommit);
    this.installSnapping(c);
    const sel = () => {
      this.bumpSelection();
      this.emit('selection', c.getActiveObject() ?? null);
    };
    c.on('selection:created', sel);
    c.on('selection:updated', sel);
    c.on('selection:cleared', sel);
    new ResizeObserver(
      debounce(() => {
        if (this.autoFit) this.fit();
      }, 60),
    ).observe(stage);
    this.applySize();
    this.history.reset(this.serialize());
    this.fit();
  }

  /** Imán al centro y a los bordes del diseño al arrastrar, con líneas guía (Alt lo desactiva). */
  private installSnapping(c: fabric.Canvas): void {
    let guides: { x: number[]; y: number[] } = { x: [], y: [] };
    c.on('object:moving', (e) => {
      const o = e.target;
      const ev = e.e as MouseEvent | undefined;
      // Las fotos dentro de un marco se arrastran para encuadrarlas: ahí no hay imán.
      const framed = /-photo$/.test((o as PxObject | undefined)?.erRole ?? '');
      if (!o || ev?.altKey || framed) {
        guides = { x: [], y: [] };
        return;
      }
      const r = o.getBoundingRect();
      // Tolerancia de unos 8 px en pantalla, sea cual sea el zoom.
      const s = snapBox(r, { w: this.width, h: this.height }, 8 / this.zoom);
      if (s.dx || s.dy) {
        o.set({ left: o.left + s.dx, top: o.top + s.dy });
        o.setCoords();
      }
      guides = { x: s.guidesX, y: s.guidesY };
    });
    const clear = () => {
      if (!guides.x.length && !guides.y.length) return;
      guides = { x: [], y: [] };
      c.requestRenderAll();
    };
    c.on('mouse:up', clear);
    c.on('selection:cleared', clear);
    c.on('after:render', ({ ctx }) => {
      if (ctx !== c.getContext() || (!guides.x.length && !guides.y.length)) return;
      const z = this.zoom;
      ctx.save();
      ctx.strokeStyle = '#ff4f7b';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (const x of guides.x) {
        ctx.moveTo(Math.round(x * z) + 0.5, 0);
        ctx.lineTo(Math.round(x * z) + 0.5, this.height * z);
      }
      for (const y of guides.y) {
        ctx.moveTo(0, Math.round(y * z) + 0.5);
        ctx.lineTo(this.width * z, Math.round(y * z) + 0.5);
      }
      ctx.stroke();
      ctx.restore();
    });
  }

  // ---------- eventos ----------
  /** 'change' (detail: {reason}), 'selection' (objeto o null), 'object-added' (objeto). Devuelve la desuscripción. */
  on(type: EditorEvent, fn: (detail: unknown) => void): () => void {
    let set = this.listeners.get(type);
    if (!set) this.listeners.set(type, (set = new Set()));
    set.add(fn);
    return () => set.delete(fn);
  }
  private emit(type: EditorEvent, detail: unknown): void {
    this.listeners.get(type)?.forEach((fn) => {
      try {
        fn(detail);
      } catch (e) {
        console.error(e);
      }
    });
  }
  private changed(reason: ChangeReason): void {
    useUI.setState((s) => ({
      docRev: s.docRev + 1,
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
    }));
    this.emit('change', { reason });
  }
  /** Avisa a la interfaz que el objeto seleccionado cambió (para refrescar paneles). */
  bumpSelection(): void {
    useUI.setState((s) => ({ selectionRev: s.selectionRev + 1 }));
  }

  // ---------- tamaño y zoom ----------
  /** Empieza un diseño en blanco. background: color CSS o null (transparente). */
  newDesign(
    w: number,
    h: number,
    background: string | null = '#ffffff',
    { keepHistory = false }: { keepHistory?: boolean } = {},
  ): void {
    this.batch(() => {
      this.canvas.clear();
      this.canvas.backgroundColor = background ?? '';
      this.width = Math.round(w);
      this.height = Math.round(h);
      this.applySize();
    });
    this.fit();
    if (keepHistory) {
      // El diseño anterior queda en el historial: "Nuevo" se puede deshacer.
      this.commit();
    } else {
      this.history.reset(this.serialize());
      this.changed('new');
    }
    this.bumpSelection();
  }

  /** Cambia el tamaño del diseño sin borrar objetos (opcionalmente reescala el contenido). */
  resize(w: number, h: number, { scaleContent = false } = {}): void {
    this.batch(() => {
      if (scaleContent) {
        const from = { w: this.width, h: this.height };
        const to = { w, h };
        for (const o of this.canvas.getObjects()) {
          const c = o.getCenterPoint();
          const r = o.getBoundingRect();
          const { cx, cy, scale } = adaptBox({ cx: c.x, cy: c.y, w: r.width, h: r.height }, from, to);
          o.set({ scaleX: o.scaleX * scale, scaleY: o.scaleY * scale });
          o.setPositionByOrigin(new fabric.Point(cx, cy), 'center', 'center');
          o.setCoords();
        }
      }
      this.width = Math.round(w);
      this.height = Math.round(h);
      this.applySize();
    });
    this.fit();
    this.commit();
  }

  private applySize(): void {
    const c = this.canvas;
    c.setDimensions({ width: this.width * this.zoom, height: this.height * this.zoom });
    c.setZoom(this.zoom);
    c.requestRenderAll();
    useUI.setState({ width: this.width, height: this.height, zoom: this.zoom });
  }

  setZoom(z: number): void {
    this.zoom = Math.min(8, Math.max(0.05, z)); // mismos límites que layout/zoom.ts
    this.applySize();
  }

  /** Zoom manteniendo fijo el punto de la pantalla (x, y) (rueda con Ctrl, pellizco). Sin punto: centro del área. */
  zoomAt(z: number, x?: number, y?: number): void {
    const st = this.stage;
    const paper = this._canvas?.wrapperEl;
    if (!st || !paper) return this.setZoom(z);
    const sr = st.getBoundingClientRect();
    const cx = x ?? sr.left + sr.width / 2;
    const cy = y ?? sr.top + sr.height / 2;
    const before = paper.getBoundingClientRect();
    const px = (cx - before.left) / this.zoom;
    const py = (cy - before.top) / this.zoom;
    this.autoFit = false;
    this.setZoom(z);
    const after = paper.getBoundingClientRect();
    st.scrollLeft += after.left + px * this.zoom - cx;
    st.scrollTop += after.top + py * this.zoom - cy;
  }

  /** Ajusta el zoom para que el diseño entre en el área visible. */
  fit(): void {
    const st = this.stage;
    if (!st || !this._canvas) return;
    const pad = window.innerWidth < 720 ? 28 : 64;
    const z = Math.min((st.clientWidth - pad) / this.width, (st.clientHeight - pad) / this.height, 1);
    this.autoFit = true;
    this.setZoom(z > 0 ? z : 1);
  }

  setBackground(color: string | null): void {
    this.canvas.backgroundColor = color ?? '';
    this.canvas.requestRenderAll();
    this.commit();
  }

  get background(): string | null {
    const bg = this._canvas?.backgroundColor;
    return typeof bg === 'string' && bg ? bg : null;
  }

  // ---------- historial ----------
  /** Agrupa cambios sin guardar pasos intermedios. Llamá a commit() después. */
  batch<T>(fn: () => T): T {
    this.suspend++;
    try {
      return fn();
    } finally {
      this.suspend--;
    }
  }
  async batchAsync<T>(fn: () => Promise<T>): Promise<T> {
    this.suspend++;
    try {
      return await fn();
    } finally {
      this.suspend--;
    }
  }

  /** Guarda un paso en el historial (llamalo después de cambiar propiedades por código). */
  commit(): void {
    if (this.suspend || !this._canvas) return;
    if (this.history.push(this.serialize())) this.changed('commit');
  }

  undo(): Promise<void> {
    return this.queueHistory(() => this.history.undo());
  }
  redo(): Promise<void> {
    return this.queueHistory(() => this.history.redo());
  }
  private queueHistory(step: () => DesignData | null): Promise<void> {
    const run = async () => {
      // Un texto a medio escribir se guarda antes de deshacer, para no perderlo.
      const a = this._canvas?.getActiveObject() as
        { isEditing?: boolean; exitEditing?: () => void } | undefined;
      if (a?.isEditing) a.exitEditing?.();
      const s = step();
      if (s) await this.restore(s);
    };
    this.historyQueue = this.historyQueue.then(run, run).catch((e: unknown) => console.error(e));
    return this.historyQueue;
  }

  serialize(): DesignData {
    const c = this.canvas;
    const json = c.toObject(CUSTOM_PROPS) as {
      objects: (Record<string, unknown> & { excludeFromExport?: boolean; erRole?: string })[];
    };
    return {
      v: 1,
      width: this.width,
      height: this.height,
      background: this.background,
      objects: json.objects.filter((o) => !o.excludeFromExport || o.erRole),
    };
  }

  private async restore(data: DesignData): Promise<void> {
    await this.batchAsync(async () => {
      this.width = data.width;
      this.height = data.height;
      await this.canvas.loadFromJSON({ objects: data.objects ?? [] });
      this.canvas.backgroundColor = data.background ?? '';
      this.applySize();
    });
    this.canvas.discardActiveObject();
    this.canvas.requestRenderAll();
    if (this.autoFit) this.fit();
    this.changed('history');
    this.bumpSelection();
    this.emit('selection', null);
  }

  /** Carga un diseño guardado y reinicia el historial. */
  async load(data: DesignData): Promise<void> {
    await this.restore(data);
    this.history.reset(this.serialize());
    this.changed('load');
  }

  // ---------- objetos e imágenes ----------
  getActive(): PxObject | null {
    return (this._canvas?.getActiveObject() as PxObject | undefined) ?? null;
  }

  /** Imagen seleccionada, o la única imagen del diseño si no hay selección. */
  getActiveImage(): (FabricImage & PxObject) | null {
    const a = this.getActive();
    if (a && isImage(a)) return a;
    if (a || !this._canvas) return null;
    const imgs = this.canvas.getObjects().filter((o) => isImage(o) && o.selectable !== false);
    return imgs.length === 1 ? (imgs[0] as FabricImage & PxObject) : null;
  }

  /** Agrega un objeto y lo selecciona. */
  add<T extends FabricObject>(obj: T, { select = true, center = false } = {}): T {
    if (center) this.centerObject(obj, false);
    this.canvas.add(obj);
    if (select) this.canvas.setActiveObject(obj);
    this.canvas.requestRenderAll();
    return obj;
  }

  centerObject(obj: FabricObject, render = true): void {
    obj.set({
      left: (this.width - obj.getScaledWidth()) / 2,
      top: (this.height - obj.getScaledHeight()) / 2,
    });
    obj.setCoords();
    if (render) this.canvas.requestRenderAll();
  }

  /** Agrega una imagen. fit: 'contain' (entra con margen), 'cover' (cubre el diseño), 'none' (tamaño real). */
  async addImage(
    src: ImageSource,
    {
      fit = 'contain',
      margin = 0.9,
      select = true,
      props = {},
    }: {
      fit?: 'contain' | 'cover' | 'none';
      margin?: number;
      select?: boolean;
      props?: Record<string, unknown>;
    } = {},
  ): Promise<FabricImage & PxObject> {
    const url = await this.toDataURL(src);
    const img = (await fabric.FabricImage.fromURL(url)) as FabricImage & PxObject;
    const iw = img.width;
    const ih = img.height;
    let s = 1;
    if (fit === 'contain') s = Math.min(1, Math.min((this.width * margin) / iw, (this.height * margin) / ih));
    if (fit === 'cover') s = Math.max(this.width / iw, this.height / ih);
    img.set({ scaleX: s, scaleY: s, ...props });
    if (props.left == null) this.centerObject(img, false);
    return this.add(img, { select });
  }

  /** Reemplaza el bitmap de una imagen manteniendo posición, tamaño visual y filtros (y guarda el paso). */
  async replaceImageElement(
    imgObj: FabricImage,
    src: ImageSource,
    { keepFilters = true, keepCrop = false } = {},
  ): Promise<FabricImage> {
    const url = await this.toDataURL(src);
    const el = await loadImage(url);
    const visW = imgObj.getScaledWidth();
    const visH = imgObj.getScaledHeight();
    const center = imgObj.getCenterPoint();
    const crop = { cropX: imgObj.cropX, cropY: imgObj.cropY, width: imgObj.width, height: imgObj.height };
    await imgObj.setSrc(url);
    if (keepCrop) imgObj.set({ ...crop, scaleX: visW / crop.width, scaleY: visH / crop.height });
    else {
      // Sin estirar: si la foto nueva tiene otra proporción, entra en la caja de la anterior.
      const sc = Math.min(visW / el.naturalWidth, visH / el.naturalHeight);
      imgObj.set({ scaleX: sc, scaleY: sc, cropX: 0, cropY: 0 });
    }
    imgObj.setPositionByOrigin(center, 'center', 'center');
    if (keepFilters && imgObj.filters.length) imgObj.applyFilters();
    imgObj.setCoords();
    this.canvas.requestRenderAll();
    this.commit();
    this.bumpSelection();
    return imgObj;
  }

  /** Convierte cualquier fuente de imagen a dataURL (los archivos se achican a 4096 px). */
  async toDataURL(src: ImageSource): Promise<string> {
    if (typeof src === 'string') return src;
    if (src instanceof Blob) return fileToDataURL(src);
    if (src instanceof HTMLCanvasElement) return src.toDataURL('image/png');
    const c = createCanvas(src.naturalWidth, src.naturalHeight);
    ctx2d(c).drawImage(src, 0, 0);
    return c.toDataURL('image/png');
  }

  /** Bitmap de una imagen como canvas de tamaño real (sin filtros salvo que se pida). */
  getImageCanvas(imgObj: FabricImage, { withFilters = false } = {}): HTMLCanvasElement {
    const src = (withFilters ? imgObj.getElement() : (imgObj._originalElement ?? imgObj.getElement())) as
      HTMLImageElement | HTMLCanvasElement;
    const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
    const h = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
    const c = createCanvas(w, h);
    ctx2d(c).drawImage(src, 0, 0);
    return c;
  }

  deleteSelection(): void {
    const objs = this.canvas.getActiveObjects().filter((o) => !isLocked(o));
    if (!objs.length) return;
    this.batch(() => {
      objs.forEach((o) => this.canvas.remove(o));
      this.canvas.discardActiveObject();
    });
    this.canvas.requestRenderAll();
    this.commit();
  }

  /** Selecciona todos los objetos que se pueden mover (Ctrl+A). */
  selectAll(): void {
    const objs = this.canvas
      .getObjects()
      .filter((o) => o.selectable !== false && o.evented !== false && o.visible && !o.excludeFromExport);
    if (!objs.length) return;
    this.canvas.discardActiveObject();
    const sel = objs.length === 1 ? objs[0]! : new fabric.ActiveSelection(objs, { canvas: this.canvas });
    this.canvas.setActiveObject(sel);
    this.canvas.requestRenderAll();
  }

  /** Copia la selección (Ctrl+C). Devuelve cuántos objetos se copiaron. */
  async copySelection(): Promise<number> {
    const objs = this.canvas.getActiveObjects().filter((o) => !isLocked(o));
    const out: Record<string, unknown>[] = [];
    for (const o of objs) {
      // Dentro de una selección múltiple las coordenadas son relativas al grupo: se clona para obtener las absolutas.
      const clone = (await o.clone(CUSTOM_PROPS)) as FabricObject;
      if (o.group) {
        const m = o.calcTransformMatrix();
        const d = fabric.util.qrDecompose(m);
        clone.set({ flipX: o.flipX, flipY: o.flipY, scaleX: d.scaleX, scaleY: d.scaleY, angle: d.angle });
        clone.setPositionByOrigin(new fabric.Point(d.translateX, d.translateY), 'center', 'center');
      }
      out.push(clone.toObject(CUSTOM_PROPS) as Record<string, unknown>);
    }
    if (out.length) this.clipboard = out;
    return out.length;
  }

  get hasClipboard(): boolean {
    return this.clipboard.length > 0;
  }

  /** Pega lo copiado con Ctrl+C, corrido un poco, y lo deja seleccionado (un solo paso de deshacer). */
  async paste(): Promise<void> {
    if (!this.clipboard.length) return;
    const objs = (await fabric.util.enlivenObjects(this.clipboard)) as FabricObject[];
    this.batch(() => {
      for (const o of objs) {
        o.set({ left: o.left + 24, top: o.top + 24 });
        (o as PxObject).id = undefined;
        o.setCoords();
        this.canvas.add(o);
      }
    });
    // La próxima vez se pega un poco más corrido, como en Canva.
    this.clipboard = this.clipboard.map((o) => ({
      ...o,
      left: Number(o.left ?? 0) + 24,
      top: Number(o.top ?? 0) + 24,
    }));
    this.canvas.discardActiveObject();
    const sel = objs.length === 1 ? objs[0]! : new fabric.ActiveSelection(objs, { canvas: this.canvas });
    this.canvas.setActiveObject(sel);
    this.canvas.requestRenderAll();
    this.commit();
    this.bumpSelection();
  }

  /** Gira lo seleccionado 90° sobre su centro (un paso de deshacer). */
  rotateSelection(deg = 90): void {
    const a = this.getActive();
    if (!a || a.lockRotation) return;
    a.rotate((((a.angle + deg) % 360) + 360) % 360);
    a.setCoords();
    this.canvas.requestRenderAll();
    this.commit();
    this.bumpSelection();
  }

  /** Sube o baja una capa lo seleccionado, sin pasar por debajo de un fondo bloqueado. */
  moveLayer(dir: 'up' | 'down'): void {
    const objs = this.canvas.getActiveObjects();
    if (!objs.length) return;
    const all = this.canvas.getObjects();
    const idx = (o: FabricObject) => this.canvas.getObjects().indexOf(o);
    const order = objs.slice().sort((a, b) => (dir === 'up' ? idx(b) - idx(a) : idx(a) - idx(b)));
    if (dir === 'down') {
      const below = all[Math.min(...objs.map(idx)) - 1];
      if (!below || isLocked(below)) return;
    }
    for (const o of order) {
      if (dir === 'up') this.canvas.bringObjectForward(o);
      else this.canvas.sendObjectBackwards(o);
    }
    this.canvas.requestRenderAll();
    this.commit();
    this.bumpSelection();
  }

  async duplicateSelection(): Promise<void> {
    const a = this.getActive();
    if (!a) return;
    const clone = (await a.clone(CUSTOM_PROPS)) as FabricObject;
    clone.set({ left: a.left + 24, top: a.top + 24 });
    if (clone instanceof fabric.ActiveSelection) {
      clone.canvas = this.canvas;
      this.batch(() => clone.forEachObject((o) => this.canvas.add(o)));
      clone.setCoords();
      this.canvas.setActiveObject(clone);
      this.commit();
    } else this.add(clone);
  }

  // ---------- exportación ----------
  /** Dibuja el diseño completo a su tamaño real (× multiplier), sin controles de selección. */
  renderToCanvas({ multiplier = 1, transparent = false } = {}): HTMLCanvasElement {
    const c = this.canvas;
    const bg = c.backgroundColor as string | TFiller;
    if (transparent) c.backgroundColor = '';
    const active = c.getActiveObject();
    const hidden = c.getObjects().filter((o) => o.excludeFromExport && o.visible);
    hidden.forEach((o) => (o.visible = false));
    const out = c.toCanvasElement(multiplier / this.zoom);
    hidden.forEach((o) => (o.visible = true));
    c.backgroundColor = bg;
    if (active) c.setActiveObject(active);
    c.requestRenderAll();
    return out;
  }

  /** JPG siempre sale con fondo blanco si el diseño es transparente. */
  async exportBlob({
    format = 'png',
    quality = 0.92,
    multiplier = 1,
    transparent = false,
  }: {
    format?: ImageFormat;
    quality?: number;
    multiplier?: number;
    transparent?: boolean;
  } = {}): Promise<Blob> {
    let canvas = this.renderToCanvas({ multiplier, transparent: transparent && format !== 'jpeg' });
    if (format === 'jpeg') {
      const flat = createCanvas(canvas.width, canvas.height);
      const g = ctx2d(flat);
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, flat.width, flat.height);
      g.drawImage(canvas, 0, 0);
      canvas = flat;
    }
    return canvasToBlob(canvas, `image/${format}`, quality);
  }

  /** Guarda un archivo en el equipo: usa las descargas de Claude si existen, si no un enlace normal. */
  async save(data: Blob | string, filename: string): Promise<boolean> {
    type Downloads = { save(r: { filename: string; data: Blob | string }): Promise<unknown> };
    try {
      const host = window as Window & { claude?: { use?: (name: string) => Promise<unknown> } };
      const pending = host.claude?.use?.('downloads') as Promise<Downloads | null> | undefined;
      const dl = pending
        ? await Promise.race([pending, new Promise<undefined>((r) => setTimeout(() => r(undefined), 4000))])
        : undefined;
      if (dl) {
        await dl.save({ filename, data });
        this.toast('Archivo guardado', 'ok');
        return true;
      }
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      if (code === 'declined') {
        this.toast('Descarga cancelada');
        return false;
      }
      if (code === 'rate_limited') {
        this.toast('Esperá un momento y probá de nuevo', 'err');
        return false;
      }
      if (
        code &&
        !['unavailable', 'not_granted', 'capability_disabled', 'capability_removed'].includes(code)
      ) {
        this.toast('No se pudo guardar el archivo', 'err');
        return false;
      }
    }
    try {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.append(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(a.href);
      }, 5000);
      return true;
    } catch {
      this.toast('No se pudo guardar el archivo', 'err');
      return false;
    }
  }

  // ---------- avisos ----------
  toast(text: string, kind: '' | 'ok' | 'err' = ''): void {
    uiActions.toast(text, kind);
  }
  busy(label?: string) {
    return uiActions.busy(label);
  }
}

/** Capa bloqueada desde el panel Capas (o fondo de plantilla): no se borra ni se copia. */
export function isLocked(o: FabricObject): boolean {
  return o.selectable === false;
}

export function isImage(o: FabricObject | null | undefined): o is FabricImage & PxObject {
  return !!o && o instanceof fabric.FabricImage;
}

function emptyDesign(width: number, height: number): DesignData {
  return { v: 1, width, height, background: '#ffffff', objects: [] };
}

export const editor = new Editor();
export type { Editor };
