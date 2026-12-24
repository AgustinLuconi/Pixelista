// Herramienta "Quitar fondo": recorta el sujeto de una foto con IA (U²-Net, en el dispositivo),
// permite ajustar el borde, retocar a pincel, poner un fondo nuevo y volver al original.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import * as fabric from 'fabric';
import type { Path } from 'fabric';
import { editor } from '@/core/editor';
import { useActiveImage } from '@/core/hooks';
import { useUI } from '@/core/store';
import type { PxObject } from '@/core/types';
import { attachBrushCursor } from '@/features/eraser/brushCursor';
import { UploadAction } from '@/features/uploads/UploadAction';
import { userMessage } from '@/lib/ai/errors';
import { services } from '@/services';
import { Button, Chips, ColorField, Empty, Hint, Section, Slider, Stack } from '@/ui/kit';
import { useSynced } from '@/ui/useSynced';
import { Compare } from './Compare';
import {
  addStroke,
  bgData,
  brushColor,
  cut,
  findByKey,
  patchFill,
  patchRefine,
  previewFillColor,
  recompose,
  refreshFill,
  restoreOriginal,
  strokeFromPath,
  type BrushMode,
  type Img,
} from './engine';
import { formatExpand, formatThreshold, type Fill, type FillMode, type Refine } from './state';

const BRUSH_MODES = [
  ['restore', 'Recuperar'],
  ['erase', 'Borrar'],
] as const;
const FILL_MODES = [
  ['none', 'Transparente'],
  ['color', 'Color'],
  ['blur', 'Desenfocado'],
] as const;

/** Preferencias del pincel (sobreviven al cambiar de herramienta). size: píxeles de pantalla. */
const brushPrefs: { mode: BrushMode; size: number } = { mode: 'restore', size: 40 };
/** Cantidad de acciones en curso o en cola (compartido entre montajes del panel). */
const useQueue = create<{ pending: number }>(() => ({ pending: 0 }));
let chain: Promise<unknown> = Promise.resolve();

/** Encola una acción: corren de a una y en orden (deslizadores y trazos rápidos no se pierden). */
function run(fn: () => Promise<unknown>, fallback: string): Promise<unknown> {
  useQueue.setState((s) => ({ pending: s.pending + 1 }));
  chain = chain
    .then(fn)
    .catch((e: unknown) => {
      console.error(e);
      editor.toast(userMessage(e, fallback), 'err');
    })
    .finally(() => useQueue.setState((s) => ({ pending: s.pending - 1 })));
  return chain;
}

/**
 * Corre fn sobre el recorte `key` cuando le toque en la cola. Se busca la imagen recién ahí: si mientras
 * tanto se deshizo algo, el objeto de Fabric ya es otro (o el recorte ya no existe y no se hace nada).
 */
const onCut = (key: string, fn: (img: Img) => Promise<void>, fallback: string) =>
  run(async () => {
    const img = findByKey(key);
    if (img) await fn(img);
  }, fallback);

const tokens = new Map<string, number>();
/** Encola un recálculo y lo saltea si mientras tanto se pidió otro igual para el mismo recorte. */
function latest(key: string, kind: 'refine' | 'fill', fn: (img: Img) => Promise<void>): void {
  const id = `${kind}:${key}`;
  const t = (tokens.get(id) ?? 0) + 1;
  tokens.set(id, t);
  void onCut(
    key,
    async (img) => {
      if (t === tokens.get(id)) await fn(img);
    },
    'No se pudo aplicar el ajuste',
  );
}

/** Deslizador que muestra el valor mientras se arrastra y aplica el ajuste al soltar. */
function EdgeSlider({
  label,
  value,
  min,
  max,
  step = 1,
  format,
  onApply,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  onApply: (v: number) => void;
}) {
  const [v, setV] = useSynced(value);
  return (
    <Slider
      label={label}
      value={v}
      min={min}
      max={max}
      step={step}
      format={format}
      onChange={setV}
      onCommit={(nv) => {
        if (nv !== value) onApply(nv);
      }}
    />
  );
}

export function Panel() {
  const active = useActiveImage();
  const zoom = useUI((s) => s.zoom);
  const working = useQueue((s) => s.pending > 0);
  /** Clave del recorte que se está retocando con el pincel (null = pincel apagado). */
  const [brushKey, setBrushKey] = useState<string | null>(null);
  const [brushMode, setBrushMode] = useState<BrushMode>(brushPrefs.mode);
  const [brushSize, setBrushSize] = useState(brushPrefs.size);
  const modeRef = useRef(brushMode);
  const cursorRef = useRef<ReturnType<typeof attachBrushCursor> | null>(null);

  const target: Img | null = active ?? (brushKey ? findByKey(brushKey) : null);
  const data = bgData(target);

  // Pincel de retoque: modo dibujo de Fabric mientras esté activo; se apaga al desmontar el panel.
  useEffect(() => {
    if (!brushKey) return;
    const cv = editor.canvas;
    cv.discardActiveObject();
    const brush = new fabric.PencilBrush(cv);
    brush.width = brushPrefs.size / (editor.zoom || 1);
    brush.color = brushColor(modeRef.current);
    cv.freeDrawingBrush = brush;
    cv.isDrawingMode = true;
    const cursor = attachBrushCursor(cv, brushPrefs.size, brushColor(modeRef.current));
    cursorRef.current = cursor;
    const onBefore = (e: { path: Path }) => {
      const p = e.path as Path & PxObject;
      // Marca temporal: se ve hasta que se aplica, pero no entra en el diseño ni en el historial.
      p.excludeFromHistory = true;
      p.set({ excludeFromExport: true, selectable: false, evented: false });
    };
    const onPath = (e: { path: Path }) => {
      const path = e.path;
      if (cv.freeDrawingBrush !== brush) return;
      const img = findByKey(brushKey);
      const stroke = img ? strokeFromPath(img, path, modeRef.current) : null;
      if (!img || !stroke) {
        cv.remove(path);
        if (!img) setBrushKey(null);
        return;
      }
      void onCut(brushKey, (cur) => addStroke(cur, stroke), 'No se pudo aplicar el pincel').finally(() => {
        cv.remove(path);
        cv.requestRenderAll();
      });
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBrushKey(null);
    };
    const offBefore = cv.on('before:path:created', onBefore);
    const offPath = cv.on('path:created', onPath);
    window.addEventListener('keydown', onKey);
    cv.requestRenderAll();
    editor.bumpSelection();
    return () => {
      offBefore();
      offPath();
      window.removeEventListener('keydown', onKey);
      cursor.destroy();
      cursorRef.current = null;
      if (cv.freeDrawingBrush === brush) cv.isDrawingMode = false;
      const img = findByKey(brushKey);
      if (img) cv.setActiveObject(img);
      cv.requestRenderAll();
      editor.bumpSelection();
    };
  }, [brushKey]);

  // El tamaño es en píxeles de pantalla: el ancho del trazo sigue al zoom.
  useEffect(() => {
    modeRef.current = brushMode;
    brushPrefs.mode = brushMode;
    brushPrefs.size = brushSize;
    const br = editor.canvas.freeDrawingBrush;
    if (!brushKey || !br) return;
    br.width = brushSize / (zoom || 1);
    br.color = brushColor(brushMode);
    cursorRef.current?.setSize(brushSize);
    cursorRef.current?.setColor(brushColor(brushMode));
  }, [brushKey, brushMode, brushSize, zoom]);

  // Si el recorte deja de existir (deshacer, borrar la imagen), se apaga el pincel.
  if (brushKey && !findByKey(brushKey)) setBrushKey(null);

  const doCut = () => {
    if (!target) return editor.toast('Seleccioná una imagen');
    void run(async () => {
      await cut(target);
      editor.toast('¡Fondo quitado!', 'ok');
    }, 'No se pudo quitar el fondo');
  };

  const doRestore = () => {
    if (!target || !data) return;
    setBrushKey(null);
    void onCut(
      data.bgKey,
      async (img) => {
        await restoreOriginal(img);
        editor.toast('Imagen original restaurada', 'ok');
      },
      'No se pudo restaurar la imagen',
    );
  };

  // Los ajustes se guardan al instante y el cálculo se encola; si llegan varios seguidos, solo corre el último.
  const refine = (patch: Partial<Refine>) => {
    if (!target || !data) return;
    patchRefine(target, patch);
    latest(data.bgKey, 'refine', recompose);
  };
  const fill = (patch: Partial<Fill>) => {
    if (!target || !data) return;
    patchFill(target, patch);
    latest(data.bgKey, 'fill', refreshFill);
  };

  return (
    <div aria-busy={working} data-bg-cut={data ? '' : undefined}>
      <Section>
        {!target ? (
          <Empty action={<UploadAction />}>Seleccioná una foto del diseño para quitarle el fondo.</Empty>
        ) : (
          <Stack>
            {!data && (
              <Button
                primary
                block
                icon="cutout"
                className="min-h-12 text-[15px]"
                disabled={working}
                onClick={doCut}
              >
                Quitar fondo
              </Button>
            )}
            {data && <Compare img={target} originalSrc={data.originalSrc} fill={data.fill} />}
            <p className="m-0 text-[13px] text-muted">
              {data
                ? 'Fondo quitado. Ajustá el borde o elegí un fondo nuevo.'
                : services.ai.isSegmentationReady()
                  ? ''
                  : 'La primera vez se descarga el modelo de IA (unos 4,5 MB).'}
            </p>
          </Stack>
        )}
        {!data && (
          <div className="mt-2">
            <Hint>
              Funciona mejor con personas, animales y productos. La foto nunca sale de tu dispositivo: la IA
              corre en tu navegador.
            </Hint>
          </div>
        )}
      </Section>

      {target && data && (
        <>
          <Section title="Borde">
            <Stack>
              <EdgeSlider
                label="Suavizar borde"
                min={0}
                max={20}
                value={data.refine.feather}
                onApply={(v) => refine({ feather: v })}
              />
              <EdgeSlider
                label="Ajustar borde"
                min={-15}
                max={15}
                value={data.refine.expand}
                format={formatExpand}
                onApply={(v) => refine({ expand: v })}
              />
              <EdgeSlider
                label="Umbral"
                min={0}
                max={90}
                step={5}
                value={data.refine.threshold}
                format={formatThreshold}
                onApply={(v) => refine({ threshold: v })}
              />
            </Stack>
          </Section>

          <Section title="Retoque manual">
            <Stack>
              <Chips
                label="Modo del pincel"
                options={BRUSH_MODES}
                value={brushMode}
                onChange={setBrushMode}
              />
              <Slider
                label="Tamaño del pincel"
                min={5}
                max={150}
                value={brushSize}
                format={(v) => `${v} px`}
                onChange={setBrushSize}
              />
              <Button
                block
                icon="brush"
                pressed={!!brushKey}
                onClick={() => setBrushKey(brushKey ? null : data.bgKey)}
              >
                {brushKey ? 'Terminar retoque' : 'Usar pincel'}
              </Button>
              <Hint>
                Pintá sobre la foto: “Recuperar” devuelve partes que se borraron y “Borrar” quita restos de
                fondo. Cada trazo se puede deshacer con Ctrl+Z y queda guardado con el diseño.
                {brushKey ? ' Esc termina el retoque.' : ''}
              </Hint>
            </Stack>
          </Section>

          <Section title="Fondo">
            <Stack>
              <Chips<FillMode>
                label="Fondo nuevo"
                options={FILL_MODES}
                value={data.fill.mode}
                onChange={(mode) => mode !== data.fill.mode && fill({ mode })}
              />
              {data.fill.mode === 'color' && (
                <ColorField
                  label="Color de fondo"
                  value={data.fill.color}
                  onChange={(c) => previewFillColor(target, c)}
                  onCommit={() => editor.commit()}
                />
              )}
              {data.fill.mode === 'blur' && (
                <EdgeSlider
                  label="Desenfoque"
                  min={4}
                  max={80}
                  step={2}
                  value={data.fill.blur}
                  onApply={(v) => fill({ blur: v })}
                />
              )}
            </Stack>
          </Section>

          <Section>
            <Button block icon="undo" disabled={working} onClick={doRestore}>
              Restaurar original
            </Button>
          </Section>
        </>
      )}
    </div>
  );
}
