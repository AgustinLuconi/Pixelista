// Herramienta "Formas": figuras básicas, colores rápidos y fondo del diseño (color, transparente o degradado).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FabricObject, Rect } from 'fabric';
import { editor } from '@/core/editor';
import { useDocRev, useSelection } from '@/core/hooks';
import type { PxObject } from '@/core/types';
import { useSynced } from '@/ui/useSynced';
import { Button, ColorField, Grid, Hint, Section, Slider, Stack } from '@/ui/kit';
import { isNoFill, toHex } from './color';
import { DocumentSwatches, Swatches } from './DocColors';
import {
  findGradient,
  gradientAngle,
  makeShape,
  removeGradient,
  setGradient,
  setGradientAngle,
  shapesIn,
} from './fabricShapes';
import { GRADIENTS, cssGradient } from './gradients';
import { QUICK_COLORS, SHAPES, cascadeSpot, designScale, previewInner } from './shapes';

/** Color para las próximas figuras (sobrevive al cambiar de herramienta). */
let nextColor: string = QUICK_COLORS[0];

const isLine = (o: FabricObject) => o.type === 'line';

function render(targets: FabricObject[]) {
  targets.forEach((o) => {
    o.dirty = true;
    o.setCoords();
  });
  editor.canvas.requestRenderAll();
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-[13px]">
      <input
        type="checkbox"
        className="size-[18px] accent-accent"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

function ShapeControls({ targets }: { targets: PxObject[] }) {
  const first = targets[0];
  const allLines = targets.every(isLine);
  const rect = targets.find((t) => t.type === 'rect');

  const [fill, setFill] = useSynced(first ? toHex(first.fill, nextColor) : nextColor);
  const noFill = first ? isNoFill(first.fill) : false;
  const [stroke, setStroke] = useSynced(toHex(first?.stroke, '#111111'));
  const [strokeW, setStrokeW] = useSynced(first?.stroke ? Math.round(first.strokeWidth || 0) : 0);
  const radiusMax = rect
    ? Math.max(1, Math.round(Math.min(rect.getScaledWidth(), rect.getScaledHeight()) / 2))
    : 0;
  const [radius, setRadius] = useSynced(
    rect ? Math.round(((rect as unknown as Rect).rx || 0) * (rect.scaleX || 1)) : 0,
  );
  const [opacity, setOpacity] = useSynced(Math.round((first?.opacity ?? 1) * 100));

  const setAll = (fn: (o: PxObject) => void, commit = false) => {
    targets.forEach(fn);
    render(targets);
    if (commit) editor.commit();
  };
  const commit = () => editor.commit();

  return (
    <Stack>
      {!allLines && (
        <Stack>
          <ColorField
            label="Relleno"
            value={fill}
            onChange={(v) => {
              setFill(v);
              setAll((o) => !isLine(o) && o.set('fill', v));
            }}
            onCommit={commit}
          />
          <Check
            label="Sin relleno"
            checked={noFill}
            onChange={(on) => {
              setAll((o) => !isLine(o) && o.set('fill', on ? 'rgba(0,0,0,0)' : fill), true);
              editor.bumpSelection();
            }}
          />
        </Stack>
      )}
      <Grid>
        <ColorField
          label="Color del borde"
          value={stroke}
          onChange={(v) => {
            setStroke(v);
            setAll((o) => o.set('stroke', v));
          }}
          onCommit={commit}
        />
        <Slider
          label="Grosor del borde"
          min={0}
          max={60}
          value={strokeW}
          format={(v) => `${v} px`}
          onChange={(v) => {
            setStrokeW(v);
            setAll((o) => {
              if (isLine(o)) o.set('strokeWidth', Math.max(1, v));
              else
                o.set({ strokeWidth: v, stroke: v > 0 ? o.stroke || stroke : o.stroke, strokeUniform: true });
            });
          }}
          onCommit={commit}
        />
      </Grid>
      {rect && (
        <Slider
          label="Redondeo de esquinas"
          min={0}
          max={radiusMax}
          value={Math.min(radius, radiusMax)}
          format={(v) => `${v} px`}
          onChange={(v) => {
            setRadius(v);
            setAll((o) => {
              if (o.type === 'rect') o.set({ rx: v / (o.scaleX || 1), ry: v / (o.scaleY || 1) });
            });
          }}
          onCommit={commit}
        />
      )}
      <Slider
        label="Opacidad"
        value={opacity}
        format={(v) => `${v}%`}
        onChange={(v) => {
          setOpacity(v);
          setAll((o) => o.set('opacity', v / 100));
        }}
        onCommit={commit}
      />
    </Stack>
  );
}

function BackgroundSection() {
  useDocRev();
  const grad = editor.mounted ? findGradient() : undefined;
  const bg = editor.mounted ? editor.background : '#ffffff';
  const [color, setColor] = useSynced(toHex(bg, '#ffffff'));

  const pickColor = (c: string) => {
    removeGradient();
    editor.setBackground(c);
    setColor(c);
  };

  return (
    <Section title="Fondo del diseño">
      <Stack>
        <ColorField
          label="Color de fondo"
          value={color}
          onChange={(v) => {
            setColor(v);
            removeGradient();
            editor.canvas.backgroundColor = v;
            editor.canvas.requestRenderAll();
          }}
          onCommit={(v) => {
            removeGradient();
            editor.setBackground(v);
          }}
        />
        <Swatches colors={QUICK_COLORS} current={grad ? null : bg} labelPrefix="Fondo" onPick={pickColor} />
        <Button
          block
          pressed={!grad && !bg}
          onClick={() => {
            removeGradient();
            editor.setBackground(null);
            editor.toast('Fondo transparente (se nota al exportar en PNG)');
          }}
        >
          <span
            className="checker inline-block size-[18px] rounded"
            style={{ backgroundSize: '10px 10px' }}
          />
          Fondo transparente
        </Button>
        {grad && <GradientAngle key={String(grad.erData?.gradient)} grad={grad} />}
        <Group label="Degradados">
          <div className="grid grid-cols-3 gap-1.5">
            {GRADIENTS.map((g) => (
              <button
                key={g.name}
                type="button"
                title={`Degradado ${g.name}`}
                aria-label={`Degradado ${g.name}`}
                aria-pressed={grad?.erData?.gradient === g.name}
                onClick={() => setGradient(g)}
                style={{ background: cssGradient(g) }}
                className="relative aspect-[3/2] overflow-hidden rounded-[10px] border border-line hover:border-accent aria-pressed:border-accent aria-pressed:outline-2 aria-pressed:outline-accent"
              >
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-1.5 py-0.5 text-left text-[11px] font-semibold text-white">
                  {g.name}
                </span>
              </button>
            ))}
          </div>
        </Group>
      </Stack>
    </Section>
  );
}

/** Ángulo del degradado de fondo: se ve en vivo y se guarda un solo paso al soltar. */
function GradientAngle({ grad }: { grad: PxObject }) {
  const def = GRADIENTS.find((g) => g.name === grad.erData?.gradient);
  const [angle, setAngle] = useSynced(gradientAngle(grad, def?.angle));
  return (
    <Slider
      label="Ángulo del degradado"
      min={0}
      max={360}
      step={15}
      value={angle}
      format={(v) => `${v}°`}
      onChange={(v) => {
        setAngle(v);
        setGradientAngle(v);
      }}
      onCommit={(v) => setGradientAngle(v, true)}
    />
  );
}

/** Título de un grupo de botones (un <label> asociaría su texto al primer botón). */
function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-xs text-muted">{label}</span>
      {children}
    </div>
  );
}

export function Panel() {
  const active = useSelection();
  useDocRev();
  const [current, setCurrent] = useState(nextColor);
  const targets = shapesIn(active);
  const has = targets.length > 0;
  const top = useRef<HTMLDivElement>(null);

  // Con una figura elegida, sus controles van primero (en el celular no hay que bajar para encontrarlos).
  useEffect(() => {
    if (has) top.current?.parentElement?.scrollTo?.({ top: 0 });
  }, [has]);

  const addShape = (id: string) => {
    const def = SHAPES.find((s) => s.id === id);
    if (!def) return;
    const scale = designScale(editor.width, editor.height);
    const obj = makeShape(def, scale * 0.3, nextColor);
    editor.centerObject(obj, false);
    obj.set(cascadeSpot({ left: obj.left, top: obj.top }, editor.canvas.getObjects(), scale * 0.03));
    obj.setCoords();
    editor.add(obj, { select: true });
  };

  const pickQuick = (c: string) => {
    nextColor = c;
    setCurrent(c);
    if (!targets.length) return;
    targets.forEach((o) => (isLine(o) ? o.set('stroke', c) : o.set('fill', c)));
    render(targets);
    editor.commit();
    editor.bumpSelection();
  };

  const selected = (
    <Section title="Figura seleccionada" key="sel">
      {has ? (
        <ShapeControls targets={targets} />
      ) : (
        <Hint>
          Seleccioná una figura para cambiar su relleno, borde y opacidad. Los colores rápidos se aplican a la
          figura seleccionada.
        </Hint>
      )}
    </Section>
  );

  return (
    <div ref={top}>
      {has && selected}
      <Section title="Figuras">
        <Grid cols={4}>
          {SHAPES.map((def) => (
            <button
              key={def.id}
              type="button"
              title={def.name}
              aria-label={def.name}
              onClick={() => addShape(def.id)}
              className="grid aspect-square place-items-center rounded-[10px] border border-line bg-panel2 p-3.5 text-ink hover:border-accent"
            >
              <svg
                viewBox="-6 -6 112 112"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth={0}
                className="size-full"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: previewInner(def) }}
              />
            </button>
          ))}
        </Grid>
      </Section>
      <Section title="Colores rápidos">
        <Stack>
          <Swatches colors={QUICK_COLORS} current={current} labelPrefix="Color" onPick={pickQuick} />
          <DocumentSwatches current={has ? toHex(targets[0]?.fill, '') || null : null} onPick={pickQuick} />
        </Stack>
      </Section>
      {!has && selected}
      <BackgroundSection />
    </div>
  );
}
