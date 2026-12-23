// Herramienta "Borrador mágico": pintás encima de lo que querés sacar y se rellena con el fondo.
// Los trazos son temporales: no se guardan en el diseño ni en el historial.
import { useCallback, useEffect, useRef, useState } from 'react';
import { PencilBrush, type FabricImage, type Path } from 'fabric';
import { editor, isImage } from '@/core/editor';
import { useUI } from '@/core/store';
import type { PxObject } from '@/core/types';
import { originalCanvas, replaceOriginal } from '@/features/bg-remove/engine';
import { UploadAction } from '@/features/uploads/UploadAction';
import { userMessage } from '@/lib/ai/errors';
import { services } from '@/services';
import { cx } from '@/ui/cx';
import { Button, Hint, Section, Slider, Stack } from '@/ui/kit';
import { attachBrushCursor, type BrushCursor } from './brushCursor';
import { buildMask, type StrokeLike } from './mask';

const STROKE = 'rgba(255,79,123,0.55)';

/** Tamaño del pincel en píxeles de pantalla (sobrevive al cambiar de herramienta). */
const settings = { size: 40 };
/** Evita dos borrados a la vez. */
const job = { running: false };

type Img = FabricImage & PxObject;
type Stroke = Path & PxObject;

const onCanvas = (o: PxObject | null): o is PxObject => !!o && editor.canvas.getObjects().includes(o);

export function Panel() {
  const zoom = useUI((s) => s.zoom);
  const [target, setTargetState] = useState<Img | null>(() => editor.getActiveImage());
  const [size, setSize] = useState(settings.size);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const strokes = useRef<Stroke[]>([]);
  const brush = useRef<PencilBrush | null>(null);
  const cursor = useRef<BrushCursor | null>(null);
  const targetRef = useRef(target);

  const ours = useCallback(() => {
    const c = editor.canvas;
    return !!brush.current && c.isDrawingMode && c.freeDrawingBrush === brush.current;
  }, []);

  const clearStrokes = useCallback(() => {
    const c = editor.canvas;
    const list = strokes.current;
    strokes.current = [];
    for (const p of list) if (c.getObjects().includes(p)) c.remove(p);
    c.requestRenderAll();
    setCount(0);
  }, []);

  const undoStroke = useCallback(() => {
    const p = strokes.current.pop();
    if (!p) return;
    editor.canvas.remove(p);
    editor.canvas.requestRenderAll();
    setCount(strokes.current.length);
  }, []);

  /** Cambia la imagen sobre la que se marca (las marcas de otra imagen se descartan). */
  const setTarget = useCallback(
    (img: Img | null) => {
      if (targetRef.current !== img && strokes.current.length) clearStrokes();
      targetRef.current = img;
      setTargetState(img);
    },
    [clearStrokes],
  );

  // Pincel activo mientras haya una imagen elegida.
  useEffect(() => {
    if (!target) return;
    const c = editor.canvas;
    brush.current ??= Object.assign(new PencilBrush(c), {
      color: STROKE,
      strokeLineCap: 'round' as const,
      strokeLineJoin: 'round' as const,
    });
    c.freeDrawingBrush = brush.current;
    c.discardActiveObject();
    c.isDrawingMode = true;
    // Círculo del tamaño del pincel que sigue al puntero.
    cursor.current = attachBrushCursor(c, settings.size, STROKE);
    c.requestRenderAll();
    return () => {
      cursor.current?.destroy();
      cursor.current = null;
      if (c.freeDrawingBrush === brush.current) c.isDrawingMode = false;
      c.requestRenderAll();
    };
  }, [target]);

  // El ancho del trazo sigue al zoom para que en pantalla mida siempre lo mismo.
  useEffect(() => {
    if (brush.current) brush.current.width = Math.max(1, size / (zoom || 1));
    cursor.current?.setSize(size);
  }, [size, zoom, target]);

  // Con marcas sin aplicar, Ctrl+Z quita la última marca (en vez de deshacer el último cambio del diseño).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      if (!strokes.current.length || (e.target as HTMLElement | null)?.closest?.('input,textarea,select'))
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      undoStroke();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [undoStroke]);

  // Trazos del pincel: fuera del diseño y del historial.
  useEffect(() => {
    const c = editor.canvas;
    const offBefore = c.on('before:path:created', ({ path }) => {
      if (!ours()) return;
      const p = path as Stroke;
      p.excludeFromHistory = true;
      p.set({ excludeFromExport: true, selectable: false, evented: false, hoverCursor: 'crosshair' });
    });
    const offCreated = c.on('path:created', ({ path }) => {
      const p = path as Stroke;
      if (!p.excludeFromHistory || !ours()) return;
      strokes.current.push(p);
      setCount(strokes.current.length);
    });
    return () => {
      offBefore();
      offCreated();
    };
  }, [ours]);

  // Tocar otra imagen la elige. Deshacer/rehacer o un diseño nuevo recrean los objetos.
  useEffect(() => {
    const offSel = editor.on('selection', (o) => {
      if (isImage(o as PxObject | null)) setTarget(o as Img);
    });
    const offChange = editor.on('change', (d) => {
      if ((d as { reason?: string } | null)?.reason !== 'commit') {
        strokes.current = [];
        setCount(0);
      }
      // si la imagen ya no está (deshacer, diseño nuevo, se borró), se toma la seleccionada
      if (!onCanvas(targetRef.current)) setTarget(editor.getActiveImage());
    });
    return () => {
      offSel();
      offChange();
    };
  }, [setTarget]);

  // Al cerrar la herramienta se borran las marcas.
  useEffect(() => clearStrokes, [clearStrokes]);

  const run = async () => {
    const img = targetRef.current;
    if (job.running) return;
    if (!img || !onCanvas(img)) return editor.toast('Seleccioná una imagen primero', 'err');
    if (!strokes.current.length) return editor.toast('Pintá encima de lo que querés borrar');
    job.running = true;
    setBusy(true);
    const b = editor.busy('Borrando lo marcado…');
    try {
      const src = editor.getImageCanvas(img);
      // fabric.Path cumple StrokeLike (path, pathOffset, strokeWidth, calcTransformMatrix).
      const mask = buildMask(img, strokes.current as unknown as StrokeLike[], src.width, src.height);
      // Foto con el fondo quitado: se borra sobre la original y se vuelve a recortar, así el cambio no se
      // pierde si después se toca un ajuste de Quitar fondo (que recorta de nuevo desde la original).
      const orig = await originalCanvas(img);
      const base = orig && orig.width === src.width && orig.height === src.height ? orig : null;
      const out = await services.ai.inpaint(base ?? src, mask, { onProgress: (f) => b.update(f) });
      // Primero se quitan los trazos (no van al historial) y después se cambia el bitmap (eso sí se guarda).
      // Con keepCrop, una imagen recortada conserva su parte oculta.
      clearStrokes();
      if (base) await replaceOriginal(img, out);
      else await editor.replaceImageElement(img, out, { keepCrop: true });
      editor.toast('Listo, se borró lo marcado', 'ok');
    } catch (e) {
      console.error(e);
      editor.toast(userMessage(e, 'No se pudo borrar. Probá con una marca más chica.'), 'err');
    } finally {
      b.done();
      job.running = false;
      setBusy(false);
    }
  };

  const chooseOther = () => {
    clearStrokes();
    setTarget(null);
    editor.toast('Tocá la imagen que querés retocar');
  };

  const img = target && onCanvas(target) ? target : null;
  const preview = Math.min(60, size);

  return (
    <>
      <Section>
        <div
          role="status"
          className={cx(
            'flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-[13px] leading-snug',
            img ? 'border-accent/25 bg-accent/10' : 'border-line bg-panel2 opacity-85',
          )}
        >
          <span
            className={cx(
              'size-2.5 flex-none rounded-full',
              img ? 'bg-accent shadow-[0_0_0_3px_rgba(255,79,123,.25)]' : 'bg-[#888]',
            )}
          />
          <span>
            {img
              ? 'Pincel activo: pintá encima de lo que querés borrar.'
              : 'Seleccioná una imagen del diseño para empezar.'}
          </span>
        </div>
        {!img && (
          <div className="mt-2 grid gap-2 text-center text-muted">
            <UploadAction />
          </div>
        )}
      </Section>
      <Section title="Pincel">
        <Slider
          label="Tamaño del pincel"
          min={6}
          max={160}
          value={size}
          format={(v) => `${v} px`}
          onChange={(v) => {
            settings.size = v;
            setSize(v);
          }}
        />
        <div className="flex h-16 items-center justify-center" aria-hidden>
          <i className="block rounded-full" style={{ width: preview, height: preview, background: STROKE }} />
        </div>
      </Section>
      <Section title="Marcas">
        <Stack>
          <span className="text-xs text-muted" data-testid="eraser-count">
            {count ? (count === 1 ? '1 trazo marcado' : `${count} trazos marcados`) : 'Sin marcas todavía'}
          </span>
          <Button primary block icon="sparkle" disabled={!img || !count || busy} onClick={() => void run()}>
            Borrar lo marcado
          </Button>
          <Button block icon="undo" disabled={!count} onClick={undoStroke}>
            Quitar último trazo
          </Button>
          <Button block icon="trash" disabled={!count} onClick={clearStrokes}>
            Limpiar marcas
          </Button>
        </Stack>
      </Section>
      <Section title="Consejos">
        <Stack>
          <Hint>
            Cubrí todo el objeto y un poquito del borde. Si queda algo, marcalo de nuevo y volvé a borrar.
          </Hint>
          <Hint>
            Funciona mejor sobre fondos con textura o lisos: pasto, cielo, pared, arena, agua. Ctrl+Z quita la
            última marca; después de borrar, deshace el borrado.
          </Hint>
          <Button block disabled={!img} onClick={chooseOther}>
            Elegir otra imagen
          </Button>
        </Stack>
      </Section>
    </>
  );
}
