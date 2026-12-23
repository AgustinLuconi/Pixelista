// Collage sobre el lienzo: cada celda es un rect (erRole 'collage-cell') con su geometría y los
// ajustes del collage en erData. Las fotos (erRole 'collage-photo') se recortan para cubrir su
// celda (ver src/lib/photofit.ts).
import * as fabric from 'fabric';
import type { FabricObject } from 'fabric';
import { editor, type ImageSource } from '@/core/editor';
import type { PxObject } from '@/core/types';
import { fitPhoto, frameGeometry, isFramedPhoto, photoOf, placeInFrame, type Frame } from '@/lib/photofit';
import {
  assignCells,
  cellRects,
  DEFAULT_LAYOUT,
  defaultSettings,
  layoutById,
  layoutForCount,
  type CollageSettings,
} from './layouts';

export const CELL_FILL = '#e6e6ee';

export interface CollageState extends CollageSettings {
  layout: string;
}

interface CellData {
  layout: string;
  index: number;
  gap?: number;
  margin?: number;
  radius?: number;
}

type Cell = fabric.Rect & Frame & { erData: CellData & Record<string, unknown> };

const cellData = (o: FabricObject) => (o as PxObject).erData as unknown as CellData;

export const isCell = (o: FabricObject | null | undefined): o is Cell =>
  !!o && (o as PxObject).erRole === 'collage-cell';

/** Celdas del collage actual, en orden. */
export function cellsOf(): Cell[] {
  return editor.canvas
    .getObjects()
    .filter(isCell)
    .sort((a, b) => cellData(a).index - cellData(b).index);
}

/** Ajustes del collage actual (o null si no hay). */
export function readState(): CollageState | null {
  if (!editor.mounted) return null;
  const first = cellsOf()[0];
  if (!first) return null;
  const d = cellData(first);
  return { layout: d.layout, gap: d.gap ?? 0, margin: d.margin ?? 0, radius: d.radius ?? 0 };
}

/** Color de las celdas vacías. */
export function cellColor(): string {
  const f = cellsOf()[0]?.fill;
  return typeof f === 'string' && f ? f : CELL_FILL;
}

export function setCellColor(color: string): void {
  cellsOf().forEach((c) => c.set('fill', color));
  editor.canvas.requestRenderAll();
}

/** Celda de un objeto: la celda misma o la de su foto. */
export function cellOfSelection(a: FabricObject | null): Cell | null {
  if (isCell(a)) return a;
  if (isFramedPhoto(a) && a.erRole === 'collage-photo')
    return cellsOf().find((c) => c.id === a.erData.frameId) ?? null;
  return null;
}

/**
 * Arma (o vuelve a acomodar) el collage. Conserva las fotos existentes en orden.
 * No guarda en el historial: quien llama hace editor.commit(). Devuelve cuántas fotos no entraron.
 */
export function build(st: CollageState): number {
  const c = editor.canvas;
  const layout = layoutById(st.layout) ?? DEFAULT_LAYOUT;
  const geo = cellRects(layout, st, editor.width, editor.height);
  const oldCells = cellsOf();
  const photos = c
    .getObjects()
    .filter((o) => isFramedPhoto(o) && o.erRole === 'collage-photo')
    .sort(
      (a, b) =>
        (((a as PxObject).erData?.index as number | undefined) ?? 0) -
        (((b as PxObject).erData?.index as number | undefined) ?? 0),
    );
  let dropped = 0;
  editor.batch(() => {
    // Mismo diseño de cuadrícula → se reutilizan las celdas y solo cambia la geometría.
    const reuse = oldCells.length === geo.length && oldCells.every((o) => cellData(o).layout === layout.id);
    const fill = (reuse ? undefined : oldCells[0]?.fill) ?? CELL_FILL;
    const cells = reuse ? oldCells : geo.map(() => new fabric.Rect() as Cell);
    if (!reuse) oldCells.forEach((o) => c.remove(o));
    photos.forEach((p) => c.remove(p));
    cells.forEach((cell, i) => {
      const g = geo[i];
      if (!g) return;
      cell.set({
        left: g.x,
        top: g.y,
        width: g.w,
        height: g.h,
        rx: g.r,
        ry: g.r,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        fill: reuse ? (cell.fill ?? CELL_FILL) : fill,
        strokeWidth: 0,
        originX: 'left',
        originY: 'top',
        selectable: true,
        hasControls: false,
        lockMovementX: true,
        lockMovementY: true,
        lockRotation: true,
        lockScalingX: true,
        lockScalingY: true,
        hoverCursor: 'pointer',
      });
      cell.id = 'collage-' + i;
      cell.erRole = 'collage-cell';
      cell.erData = { layout: layout.id, index: i, gap: st.gap, margin: st.margin, radius: st.radius };
      cell.setCoords();
    });
    if (!reuse) c.insertAt(0, ...cells);
    // Fotos: cada una se queda en su celda (si el diseño nuevo la tiene); las demás van a celdas libres.
    const kept: FabricObject[] = [];
    const slots = assignCells(
      photos.map((p) => Number((p as PxObject).erData?.index ?? 0)),
      cells.length,
    );
    photos.forEach((p, i) => {
      const k = slots[i];
      const cell = k == null ? undefined : cells[k];
      if (k == null || !cell || !isFramedPhoto(p)) {
        dropped++;
        return;
      }
      p.erData = { ...p.erData, index: k, frameId: cell.id ?? '' };
      fitPhoto(p, frameGeometry(cell));
      kept.push(p);
    });
    if (kept.length) c.insertAt(cells.length, ...kept);
  });
  c.requestRenderAll();
  return dropped;
}

/** Cambia de diseño de cuadrícula conservando ajustes y fotos. Guarda el paso. */
export function chooseLayout(id: string): void {
  const st = { ...(readState() ?? defaultSettings(editor.width, editor.height)), layout: id };
  const dropped = build(st);
  editor.commit();
  editor.bumpSelection();
  if (dropped)
    editor.toast(
      `${dropped === 1 ? 'Se quitó 1 foto que no entraba' : `Se quitaron ${dropped} fotos que no entraban`} (podés deshacer)`,
    );
}

/** Cambia espaciado, margen o radio en vivo (sin guardar). */
export function updateSettings(patch: Partial<CollageSettings>): void {
  const cur = readState();
  if (!cur) return;
  build({ ...cur, ...patch });
}

/** Cambia el tamaño del diseño y reacomoda el collage. Guarda el paso. */
export function resizeCollage(w: number, h: number): void {
  editor.batch(() => {
    editor.resize(w, h);
    const cur = readState();
    if (cur) build(cur);
  });
  editor.commit();
}

/**
 * Sube fotos al collage: empieza por la celda seleccionada (o la de la foto seleccionada) y sigue
 * por las celdas vacías en orden. Si no hay collage, arma uno con la cantidad justa de celdas.
 */
export async function addPhotos(files: ImageSource[]): Promise<void> {
  if (!files.length) return;
  if (!readState()) {
    const l = layoutForCount(files.length);
    build({ ...defaultSettings(editor.width, editor.height), layout: l.id });
  }
  const cells = cellsOf();
  const start = cellOfSelection(editor.getActive());
  const targets: Cell[] = [];
  if (start) targets.push(start);
  for (const cl of cells)
    if (targets.length < files.length && !targets.includes(cl) && !photoOf(cl)) targets.push(cl);
  if (!targets.length) {
    editor.commit();
    editor.toast('No quedan celdas libres. Seleccioná una celda para cambiar su foto.');
    return;
  }
  const b = editor.busy('Agregando fotos…');
  try {
    let last: FabricObject | null = null;
    await editor.batchAsync(async () => {
      for (let i = 0; i < targets.length && i < files.length; i++) {
        const cell = targets[i];
        const file = files[i];
        if (!cell || !file) continue;
        b.update(i / files.length);
        last = await placeInFrame(cell, file, { index: cellData(cell).index });
      }
    });
    if (files.length > targets.length)
      editor.toast(
        `Entraron ${targets.length} de ${files.length} fotos. Elegí un diseño con más celdas para el resto.`,
      );
    if (last) editor.canvas.setActiveObject(last);
    editor.canvas.requestRenderAll();
  } catch (e) {
    console.error(e);
    editor.toast('No se pudo abrir alguna imagen', 'err');
  } finally {
    editor.commit();
    editor.bumpSelection();
    b.done();
  }
}

/**
 * Intercambia las fotos de dos celdas (si una está vacía, la foto se muda). Cada foto se vuelve a
 * encuadrar centrada en su celda nueva. Guarda el paso.
 */
export function swapCells(a: Cell, b: Cell): void {
  if (a === b) return;
  const pa = photoOf(a);
  const pb = photoOf(b);
  if (!pa && !pb) return;
  const moveTo = (p: NonNullable<typeof pa>, cell: Cell) => {
    p.erData = { ...p.erData, frameId: cell.id ?? '', index: cellData(cell).index, cx: 0.5, cy: 0.5 };
    fitPhoto(p, frameGeometry(cell));
  };
  editor.batch(() => {
    if (pa) moveTo(pa, b);
    if (pb) moveTo(pb, a);
  });
  const c = editor.canvas;
  if (pa) c.setActiveObject(pa);
  c.requestRenderAll();
  editor.commit();
  editor.bumpSelection();
}
