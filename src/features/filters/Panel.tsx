// Herramienta "Ajustes": filtros con un clic, ajustes finos (luz, color, detalle, efectos),
// giro, volteo y recorte de la imagen seleccionada.
// El estado vive en obj.erData (state.ts) y obj.filters se reconstruye siempre a partir de él (engine.ts).
import { useEffect, useRef, useState } from 'react';
import { editor } from '@/core/editor';
import { useActiveImage } from '@/core/hooks';
import { UploadAction } from '@/features/uploads/UploadAction';
import { cx } from '@/ui/cx';
import { Icon } from '@/ui/icons';
import { Button, Chips, Empty, Field, Grid, Hint, Section, Slider, Stack, Tile } from '@/ui/kit';
import { formatZoom, rotateAngle } from './chain';
import {
  applyCrop,
  applyToAll,
  drawThumbs,
  pushState,
  showOriginal,
  THUMB,
  thumbsKey,
  type Img,
} from './engine';
import { PRESETS } from './presets';
import {
  ADJ_DEFAULT,
  CROP_DEFAULT,
  isNeutralAdjust,
  readState,
  type AdjustKey,
  type CropBox,
  type FilterState,
  type Ratio,
} from './state';

type Tab = 'filtros' | 'ajustes' | 'recortar';
const TABS = [
  ['filtros', 'Filtros'],
  ['ajustes', 'Ajustes'],
  ['recortar', 'Recortar y girar'],
] as const;
const RATIO_OPTIONS: readonly (readonly [Ratio, string])[] = [
  ['free', 'Original'],
  ['1:1', '1:1'],
  ['4:5', '4:5'],
  ['16:9', '16:9'],
  ['9:16', '9:16'],
  ['3:2', '3:2'],
];

/** Pestaña abierta (sobrevive al cambiar de herramienta). */
let lastTab: Tab = 'filtros';

const signed = (v: number) => (v > 0 ? '+' : '') + v;
const plain = (v: number) => String(v);
const pct = (v: number) => v + '%';

type SliderDef = [AdjustKey, string, number, number, ((v: number) => string)?];
const GROUPS: [string, SliderDef[]][] = [
  [
    'Luz',
    [
      ['brightness', 'Brillo', -100, 100],
      ['contrast', 'Contraste', -100, 100],
      ['exposure', 'Exposición', -100, 100],
    ],
  ],
  [
    'Color',
    [
      ['saturation', 'Saturación', -100, 100],
      ['vibrance', 'Intensidad', -100, 100],
      ['temperature', 'Temperatura', -100, 100],
      ['hue', 'Tono', -180, 180, (v) => v + '°'],
    ],
  ],
  [
    'Detalle y efectos',
    [
      ['sharpen', 'Nitidez', 0, 100, plain],
      ['blur', 'Desenfoque', 0, 100, plain],
      ['grain', 'Grano', 0, 100, plain],
      ['vignette', 'Viñeta', 0, 100, plain],
    ],
  ],
];

/** Vista previa en vivo limitada a un cuadro por vez; al soltar se guarda en el historial. */
function useLivePreview(img: Img | null) {
  const pending = useRef<{ raf: number; st: FilterState | null }>({ raf: 0, st: null });
  // Al cambiar de imagen o cerrar el panel: si quedó algo sin aplicar, se aplica y se guarda.
  useEffect(
    () => () => {
      const p = pending.current;
      if (!p.raf) return;
      cancelAnimationFrame(p.raf);
      p.raf = 0;
      if (img && p.st) pushState(img, p.st, { commit: true });
    },
    [img],
  );
  return {
    schedule(st: FilterState) {
      const p = pending.current;
      p.st = st;
      if (p.raf || !img) return;
      p.raf = requestAnimationFrame(() => {
        p.raf = 0;
        if (p.st) pushState(img, p.st);
      });
    },
    commit(st: FilterState, opts: { crop?: boolean } = {}) {
      const p = pending.current;
      if (p.raf) cancelAnimationFrame(p.raf);
      p.raf = 0;
      if (img) pushState(img, st, { commit: true, ...opts });
    },
  };
}

export function Panel() {
  const img = useActiveImage();
  const [shown, setShown] = useState(img);
  const [st, setSt] = useState(() => readState(img?.erData));
  // Otra imagen (o la misma después de deshacer, que es un objeto nuevo): releemos su estado.
  if (img !== shown) {
    setShown(img);
    setSt(readState(img?.erData));
  }
  const [tab, setTab] = useState<Tab>(lastTab);
  const live = useLivePreview(img);

  if (!img)
    return (
      <Empty action={<UploadAction />}>
        Seleccioná una imagen del diseño para aplicarle filtros y ajustes.
      </Empty>
    );

  /** Cambia el estado: 'live' mientras se arrastra, 'commit' al soltar. */
  const update = (next: FilterState, mode: 'live' | 'commit', opts?: { crop?: boolean }) => {
    setSt(next);
    if (mode === 'commit') live.commit(next, opts);
    else live.schedule(next);
  };

  const setAdjust = (key: AdjustKey, v: number, mode: 'live' | 'commit') =>
    update({ ...st, adjust: { ...st.adjust, [key]: v } }, mode);

  const choosePreset = (id: string) =>
    update({ ...st, preset: id, amount: st.preset === id ? st.amount : 100 }, 'commit');

  const setCrop = (patch: Partial<CropBox>, mode: 'live' | 'commit') => {
    const next = { ...st, cropBox: { ...st.cropBox, ...patch } };
    if (mode === 'live') {
      // recorte inmediato (barato) y filtros en el próximo cuadro (la viñeta se centra en el recorte)
      applyCrop(img, next.cropBox);
      editor.canvas.requestRenderAll();
    }
    update(next, mode, { crop: true });
  };

  const reset = () => {
    update({ ...st, adjust: { ...ADJ_DEFAULT }, preset: 'original', amount: 100 }, 'commit');
    editor.toast('Ajustes restablecidos');
  };

  const toAll = () => {
    const n = applyToAll(st);
    editor.toast(`Aplicado a ${n} ${n === 1 ? 'imagen' : 'imágenes'}`, 'ok');
  };

  const transform = (fn: (o: Img) => void) => {
    fn(img);
    img.setCoords();
    editor.canvas.requestRenderAll();
    editor.commit();
    editor.bumpSelection();
  };
  const rotate = (deg: number) =>
    transform((o) => {
      const c = o.getCenterPoint();
      o.set('angle', rotateAngle(o.angle, deg));
      o.setPositionByOrigin(c, 'center', 'center');
    });

  return (
    <Stack className="gap-1">
      <Chips
        label="Secciones"
        options={TABS}
        value={tab}
        onChange={(v) => {
          lastTab = v;
          setTab(v);
        }}
      />

      {tab === 'filtros' && (
        <Section>
          <PresetGrid img={img} value={st.preset} onPick={choosePreset} />
          {st.preset !== 'original' && (
            <div className="mt-3">
              <Slider
                label="Intensidad del filtro"
                value={st.amount}
                format={pct}
                onChange={(v) => update({ ...st, amount: v }, 'live')}
                onCommit={(v) => update({ ...st, amount: v }, 'commit')}
              />
            </div>
          )}
        </Section>
      )}

      {tab === 'ajustes' &&
        GROUPS.map(([title, defs]) => (
          <Section key={title} title={title}>
            <Stack className="gap-3">
              {defs.map(([key, label, min, max, fmt = signed]) => (
                <Slider
                  key={key}
                  label={label}
                  min={min}
                  max={max}
                  value={st.adjust[key]}
                  format={fmt}
                  onChange={(v) => setAdjust(key, v, 'live')}
                  onCommit={(v) => setAdjust(key, v, 'commit')}
                  onReset={() => setAdjust(key, 0, 'commit')}
                />
              ))}
              {title === 'Detalle y efectos' && <Hint>Doble clic en un deslizador lo vuelve a cero.</Hint>}
            </Stack>
          </Section>
        ))}

      {tab === 'recortar' && (
        <>
          <Section title="Girar y voltear">
            <Grid cols={2}>
              <Button icon="rotate" className="[&>svg]:-scale-x-100" onClick={() => rotate(-90)}>
                Girar ⟲ 90°
              </Button>
              <Button icon="rotate" onClick={() => rotate(90)}>
                Girar ⟳ 90°
              </Button>
              <Button
                icon="flipH"
                title="Voltear horizontal"
                onClick={() => transform((o) => o.set('flipX', !o.flipX))}
              >
                Horizontal
              </Button>
              <Button
                icon="flipV"
                title="Voltear vertical"
                onClick={() => transform((o) => o.set('flipY', !o.flipY))}
              >
                Vertical
              </Button>
            </Grid>
          </Section>
          <Section title="Recortar">
            <Stack className="gap-3">
              <Field label="Proporción">
                <div className="[&_button]:flex-[1_0_auto] [&_button]:px-2">
                  <Chips
                    label="Proporción"
                    options={RATIO_OPTIONS}
                    value={st.cropBox.ratio}
                    onChange={(v) => setCrop({ ratio: v, x: 50, y: 50 }, 'commit')}
                  />
                </div>
              </Field>
              {/* "Acercar": 0 = sin recorte, 80 = 5×. Internamente cropBox.zoom = % del lado que queda. */}
              <Slider
                label="Acercar"
                min={0}
                max={80}
                value={100 - st.cropBox.zoom}
                format={formatZoom}
                onChange={(v) => setCrop({ zoom: 100 - v }, 'live')}
                onCommit={(v) => setCrop({ zoom: 100 - v }, 'commit')}
              />
              <Slider
                label="Posición horizontal"
                value={st.cropBox.x}
                format={pct}
                onChange={(v) => setCrop({ x: v }, 'live')}
                onCommit={(v) => setCrop({ x: v }, 'commit')}
              />
              <Slider
                label="Posición vertical"
                value={st.cropBox.y}
                format={pct}
                onChange={(v) => setCrop({ y: v }, 'live')}
                onCommit={(v) => setCrop({ y: v }, 'commit')}
              />
              <Button icon="crop" block onClick={() => setCrop({ ...CROP_DEFAULT }, 'commit')}>
                Quitar recorte
              </Button>
              <Hint>El recorte no borra nada: podés cambiarlo o quitarlo cuando quieras.</Hint>
            </Stack>
          </Section>
        </>
      )}

      <Section>
        <CompareButton img={img} disabled={st.preset === 'original' && isNeutralAdjust(st.adjust)} />
        <Grid cols={2} className="mt-2">
          <Button
            className="text-[12.5px]"
            title="Quita el filtro y los ajustes (no el recorte ni el giro)"
            onClick={reset}
          >
            Restablecer
          </Button>
          <Button className="text-[12.5px]" title="Aplicar a todas las imágenes del diseño" onClick={toAll}>
            Aplicar a todas
          </Button>
        </Grid>
      </Section>
    </Stack>
  );
}

/**
 * "Ver original": mientras se mantiene apretado (mouse, dedo o teclado) se ve la foto sin filtros ni ajustes.
 * Solo cambia lo que se dibuja: el diseño, el historial y lo que se guarda no se tocan.
 */
function CompareButton({ img, disabled }: { img: Img; disabled: boolean }) {
  const [holding, setHolding] = useState(false);
  useEffect(() => {
    if (!holding) return;
    const restore = showOriginal(img);
    const end = () => setHolding(false);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', end);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', end);
      restore();
    };
  }, [holding, img]);
  const off = disabled && !holding;
  return (
    <button
      type="button"
      disabled={off}
      aria-pressed={holding}
      title="Mantené apretado para ver la foto sin filtros ni ajustes"
      className={cx(
        'inline-flex min-h-[38px] w-full touch-none items-center justify-center gap-2 rounded-[9px] border px-3.5 text-[12.5px] font-semibold select-none disabled:cursor-default disabled:opacity-40',
        holding ? 'border-accent bg-accent-soft' : 'border-line bg-panel2 hover:border-[#44444f]',
      )}
      onPointerDown={(e) => {
        if (e.button === 0) setHolding(true);
      }}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          setHolding(true);
        }
      }}
      onKeyUp={() => setHolding(false)}
      onBlur={() => setHolding(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Icon name="eye" />
      {holding ? 'Viendo el original' : 'Mantené apretado para ver el original'}
    </button>
  );
}

/** Galería de filtros con vistas previas en vivo de la imagen (respetan el recorte). */
function PresetGrid({ img, value, onPick }: { img: Img; value: string; onPick: (id: string) => void }) {
  const canvases = useRef(new Map<string, HTMLCanvasElement>());
  const key = thumbsKey(img);
  useEffect(() => {
    const t = setTimeout(() => {
      const list = PRESETS.flatMap((p) => {
        const canvas = canvases.current.get(p.id);
        return canvas ? [{ id: p.id, canvas }] : [];
      });
      drawThumbs(img, list);
    }, 120);
    return () => clearTimeout(t);
  }, [img, key]);

  return (
    <div
      role="list"
      aria-label="Filtros"
      className="grid grid-cols-4 gap-1.5 max-md:auto-cols-[76px] max-md:grid-flow-col max-md:grid-cols-none max-md:overflow-x-auto max-md:pb-1"
    >
      {PRESETS.map((p) => (
        <div role="listitem" key={p.id} data-preset={p.id}>
          <Tile title={p.name} pressed={p.id === value} onClick={() => onPick(p.id)}>
            <canvas
              width={THUMB}
              height={THUMB}
              className="bg-black"
              ref={(el) => {
                if (el) canvases.current.set(p.id, el);
                else canvases.current.delete(p.id);
              }}
            />
            <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 to-transparent px-1.5 py-1 text-left text-[10.5px] text-white">
              {p.name}
            </span>
          </Tile>
        </div>
      ))}
    </div>
  );
}
