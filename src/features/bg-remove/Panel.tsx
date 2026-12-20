// Herramienta "Quitar fondo": recorta el sujeto de una foto con IA (U²-Net, en el dispositivo),
// permite ajustar el borde, retocar a pincel, poner un fondo nuevo y volver al original.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import * as fabric from 'fabric';
import type { Path } from 'fabric';
import { editor } from '@/core/editor';
import { useActiveImage } from '@/core/hooks';
import type { PxObject } from '@/core/types';
import { services } from '@/services';
import { Button, Chips, ColorField, Empty, Hint, Section, Slider, Stack } from '@/ui/kit';
import { useSynced } from '@/ui/useSynced';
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

/** Preferencias del pincel (sobreviven al cambiar de herramienta). */
const brushPrefs: { mode: BrushMode; size: number } = { mode: 'restore', size: 40 };
/** Cantidad de acciones en curso o en cola (compartido entre montajes del panel). */
const useQueue = create<{ pending: number }>(() => ({ pending: 0 }));
let chain: Promise<unknown> = Promise.resolve();

/** Encola una acción: corren de a una y en orden (deslizadores y trazos rápidos no se pierden). */
function run(fn: () => Promise<unknown>, fallback: string): void {
  useQueue.setState((s) => ({ pending: s.pending + 1 }));
  chain = chain
    .then(fn)
    .catch((e: unknown) => {
      console.error(e);
      editor.toast((e as Error | null)?.message || fallback, 'err');
    })
    .finally(() => useQueue.setState((s) => ({ pending: s.pending - 1 })));
}

const tokens = { refine: 0, fill: 0 };
/** Encola un recálculo y lo saltea si mientras tanto se pidió otro igual. */
function latest(img: Img, kind: keyof typeof tokens, fn: (img: Img) => Promise<void>): void {
  const t = ++tokens[kind];
  run(async () => {
    if (t === tokens[kind]) await fn(img);
  }, 'No se pudo aplicar el ajuste');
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
  const working = useQueue((s) => s.pending > 0);
  /** Clave del recorte que se está retocando con el pincel (null = pincel apagado). */
  const [brushKey, setBrushKey] = useState<string | null>(null);
  const [brushMode, setBrushMode] = useState<BrushMode>(brushPrefs.mode);
  const [brushSize, setBrushSize] = useState(brushPrefs.size);
  const modeRef = useRef(brushMode);

  const target: Img | null = active ?? (brushKey ? findByKey(brushKey) : null);
  const data = bgData(target);

  // Pincel de retoque: modo dibujo de Fabric mientras esté activo; se apaga al desmontar el panel.
  useEffect(() => {
    if (!brushKey) return;
    const cv = editor.canvas;
    cv.discardActiveObject();
    cv.freeDrawingBrush = new fabric.PencilBrush(cv);
    cv.freeDrawingBrush.width = brushPrefs.size;
    cv.freeDrawingBrush.color = brushColor(modeRef.current);
    cv.isDrawingMode = true;
    const onBefore = (e: { path: Path }) => {
      (e.path as Path & PxObject).excludeFromHistory = true;
    };
    const onPath = (e: { path: Path }) => {
      const path = e.path;
      cv.remove(path);
      const img = findByKey(brushKey);
      if (!img) return setBrushKey(null);
      void run(() => addStroke(img, path, modeRef.current), 'No se pudo aplicar el pincel');
    };
    const offBefore = cv.on('before:path:created', onBefore);
    const offPath = cv.on('path:created', onPath);
    cv.requestRenderAll();
    editor.bumpSelection();
    return () => {
      offBefore();
      offPath();
      cv.isDrawingMode = false;
      const img = findByKey(brushKey);
      if (img) cv.setActiveObject(img);
      cv.requestRenderAll();
      editor.bumpSelection();
    };
  }, [brushKey]);

  useEffect(() => {
    modeRef.current = brushMode;
    brushPrefs.mode = brushMode;
    brushPrefs.size = brushSize;
    const br = editor.canvas.freeDrawingBrush;
    if (!brushKey || !br) return;
    br.width = brushSize;
    br.color = brushColor(brushMode);
  }, [brushKey, brushMode, brushSize]);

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
    void run(async () => {
      await restoreOriginal(target);
      editor.toast('Imagen original restaurada', 'ok');
    }, 'No se pudo restaurar la imagen');
  };

  // Los ajustes se guardan al instante y el cálculo se encola; si llegan varios seguidos, solo corre el último.
  const refine = (patch: Partial<Refine>) => {
    if (!target || !data) return;
    patchRefine(target, patch);
    latest(target, 'refine', recompose);
  };
  const fill = (patch: Partial<Fill>) => {
    if (!target || !data) return;
    patchFill(target, patch);
    latest(target, 'fill', refreshFill);
  };

  return (
    <div aria-busy={working} data-bg-cut={data ? '' : undefined}>
      <Section>
        {!target ? (
          <Empty>Seleccioná una foto del diseño para quitarle el fondo.</Empty>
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
            <p className="m-0 text-xs text-muted">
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
              <Slider label="Tamaño del pincel" min={5} max={150} value={brushSize} onChange={setBrushSize} />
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
                fondo.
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
