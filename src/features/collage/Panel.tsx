// Herramienta "Collage": cuadrículas de 2 a 9 fotos que ocupan todo el diseño.
import { useCallback, useEffect, useReducer, useState } from 'react';
import * as fabric from 'fabric';
import { editor } from '@/core/editor';
import { useDocRev, useEditorEvent, useSelection } from '@/core/hooks';
import { useUI } from '@/core/store';
import { PhotoControls } from '@/features/templates/PhotoControls';
import { useScrollIntoViewOnShow } from '@/features/templates/useScrollOnShow';
import { photoOf, pickImageFor } from '@/lib/photofit';
import { Chips, ColorField, FileButton, Hint, Section, Slider, Stack } from '@/ui/kit';
import {
  addPhotos,
  cellColor,
  cellsOf,
  chooseLayout,
  isCell,
  readState,
  resizeCollage,
  setCellColor,
  updateSettings,
} from './collage';
import {
  cellRects,
  COLLAGE_SIZES,
  COUNT_FILTERS,
  filterLayouts,
  type CollageLayout,
  type CollageSizeId,
  type CountFilter,
} from './layouts';

/** Filtro elegido (sobrevive al cambiar de herramienta). */
let lastFilter: CountFilter = 'all';

function toHex(c: string | null): string | null {
  if (!c) return null;
  try {
    return '#' + new fabric.Color(c).toHex().toLowerCase();
  } catch {
    return null;
  }
}

function LayoutTile({ layout, ar, pressed }: { layout: CollageLayout; ar: number; pressed: boolean }) {
  const vw = 100;
  const vh = Math.min(180, Math.max(50, 100 / ar));
  const geo = cellRects(layout, { gap: 4, margin: 4, radius: 2 }, vw, vh);
  return (
    <button
      type="button"
      title={layout.name}
      aria-label={layout.name}
      aria-pressed={pressed}
      data-layout={layout.id}
      onClick={() => chooseLayout(layout.id)}
      className="group grid aspect-square place-items-center rounded-[10px] border border-line bg-panel2 p-1.5 hover:border-accent aria-pressed:border-accent aria-pressed:bg-accent-soft"
    >
      <svg viewBox={`0 0 ${vw} ${vh}`} aria-hidden="true" className="size-full">
        {geo.map((g, i) => (
          <rect
            key={i}
            x={g.x}
            y={g.y}
            width={g.w}
            height={g.h}
            rx={2}
            className="fill-muted opacity-75 group-aria-pressed:fill-accent group-aria-pressed:opacity-100"
          />
        ))}
      </svg>
    </button>
  );
}

export function Panel() {
  useDocRev();
  const sel = useSelection();
  const width = useUI((s) => s.width);
  const height = useUI((s) => s.height);
  const [, force] = useReducer((x: number) => x + 1, 0);
  const [filter, setFilterState] = useState<CountFilter>(lastFilter);
  const setFilter = (f: CountFilter) => {
    lastFilter = f;
    setFilterState(f);
  };

  const st = readState();
  const cell = isCell(sel) ? sel : null;
  const cellRef = useScrollIntoViewOnShow(!!cell);

  // Tocar una celda vacía con la herramienta abierta abre el selector de fotos.
  useEffect(() => {
    if (!editor.mounted) return;
    const c = editor.canvas;
    const onUp = (e: { target?: fabric.FabricObject; e: Event }) => {
      const t = e.target;
      if (!isCell(t) || photoOf(t)) return;
      if ('button' in e.e && (e.e as MouseEvent).button > 0) return;
      pickImageFor(t);
    };
    c.on('mouse:up', onUp);
    return () => {
      c.off('mouse:up', onUp);
    };
  }, []);
  useEditorEvent(
    'selection',
    useCallback(() => force(), []),
  );

  const live = (patch: Parameters<typeof updateSettings>[0]) => {
    updateSettings(patch);
    force();
  };
  const commit = () => editor.commit();

  return (
    <>
      {cell && (
        <div ref={cellRef}>
          <Section title="Celda seleccionada">
            <Stack>
              <Hint>
                Celda {Number(cell.erData.index) + 1} de {cellsOf().length}.{' '}
                {photoOf(cell) ? 'Ya tiene foto.' : 'Está vacía.'}
              </Hint>
              <FileButton onFiles={(f) => void addPhotos(f.slice(0, 1))}>Subir foto a esta celda</FileButton>
            </Stack>
          </Section>
        </div>
      )}
      <PhotoControls />
      <Section title="Diseños">
        <Stack>
          <Chips label="Cantidad de fotos" options={COUNT_FILTERS} value={filter} onChange={setFilter} />
          <div className="grid grid-cols-4 gap-2">
            {filterLayouts(filter).map((l) => (
              <LayoutTile key={l.id} layout={l} ar={width / height} pressed={st?.layout === l.id} />
            ))}
          </div>
        </Stack>
      </Section>
      <Section title="Fotos">
        <Stack>
          <FileButton primary multiple onFiles={(f) => void addPhotos(f)}>
            Subir fotos
          </FileButton>
          <Hint>Se ubican en las celdas libres, en orden. Tocá una celda vacía para elegir su foto.</Hint>
        </Stack>
      </Section>
      {st ? (
        <Section title="Ajustes">
          <Stack>
            <Slider
              label="Espaciado"
              min={0}
              max={80}
              value={st.gap}
              format={(v) => `${v} px`}
              onChange={(v) => live({ gap: v })}
              onCommit={commit}
            />
            <Slider
              label="Margen"
              min={0}
              max={160}
              value={st.margin}
              format={(v) => `${v} px`}
              onChange={(v) => live({ margin: v })}
              onCommit={commit}
            />
            <Slider
              label="Esquinas redondeadas"
              min={0}
              max={200}
              value={st.radius}
              format={(v) => `${v} px`}
              onChange={(v) => live({ radius: v })}
              onCommit={commit}
            />
            <ColorField
              label="Color de fondo y bordes"
              value={toHex(editor.background) ?? '#ffffff'}
              onChange={(v) => {
                editor.canvas.backgroundColor = v;
                editor.canvas.requestRenderAll();
                force();
              }}
              onCommit={(v) => editor.setBackground(v)}
            />
            <ColorField
              label="Color de las celdas vacías"
              value={toHex(cellColor()) ?? '#e6e6ee'}
              onChange={(v) => {
                setCellColor(v);
                force();
              }}
              onCommit={commit}
            />
          </Stack>
        </Section>
      ) : null}
      <Section title="Cambiar tamaño del collage">
        <div className="[&>[role=group]]:grid [&>[role=group]]:grid-cols-2">
          <Chips<CollageSizeId>
            label="Tamaño del collage"
            options={COLLAGE_SIZES.map((s) => [s.id, s.name] as const)}
            value={COLLAGE_SIZES.find((s) => s.w === width && s.h === height)?.id ?? null}
            onChange={(id) => {
              const s = COLLAGE_SIZES.find((x) => x.id === id);
              if (s) resizeCollage(s.w, s.h);
            }}
          />
        </div>
      </Section>
      {!st && <Hint>Elegí un diseño para armar el collage sobre todo el lienzo.</Hint>}
    </>
  );
}
