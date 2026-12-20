// Herramienta "Texto": agregar títulos y párrafos, estilos listos y controles del texto seleccionado.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import * as fabric from 'fabric';
import { editor } from '@/core/editor';
import { useDocRev, useSelection } from '@/core/hooks';
import { cx } from '@/ui/cx';
import { Chips, ColorField, Field, Grid, Hint, Section, Slider, Stack, TextField } from '@/ui/kit';
import { useSynced } from '@/ui/useSynced';
import { toHex } from '../elements/color';
import { DocumentSwatches } from '../elements/DocColors';
import { designScale } from '../elements/shapes';
import { FONTS, FONT_FALLBACK, baseFamily, ensureFont } from './fonts';
import {
  TEXT_PRESETS,
  addButtonProps,
  isBoldWeight,
  presetProps,
  toggleUpper,
  type AddKind,
} from './presets';
import { addText, applyFont, refreshTexts, setTextProps, textsIn, type TextObj } from './textOps';

const scale = () => designScale(editor.width, editor.height);
const commit = () => editor.commit();

const ALIGNS = [
  ['left', 'Izq.'],
  ['center', 'Centro'],
  ['right', 'Der.'],
  ['justify', 'Justif.'],
] as const;
type Align = (typeof ALIGNS)[number][0];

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

function Toggle({
  title,
  pressed,
  onClick,
  style,
  children,
}: {
  title: string;
  pressed: boolean;
  onClick: () => void;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={pressed}
      onClick={onClick}
      style={style}
      className="min-h-[38px] rounded-lg border border-line bg-panel2 text-sm aria-pressed:border-accent aria-pressed:bg-accent-soft"
    >
      {children}
    </button>
  );
}

function TextControls({ targets }: { targets: TextObj[] }) {
  const o = targets[0] as TextObj;
  const set = (props: Record<string, unknown>, save = false) => setTextProps(targets, props, save);

  const [text, setText] = useSynced(o.text);
  const family = baseFamily(o.fontFamily);
  const fontSize = Math.round(o.fontSize * (o.scaleY || 1));
  const [size, setSize] = useSynced(fontSize);
  const sizeMax = Math.max(400, Math.round(scale() * 0.4), fontSize);
  const [color, setColor] = useSynced(toHex(o.fill, '#111111'));
  const [spacing, setSpacing] = useSynced(o.charSpacing || 0);
  const [lineH, setLineH] = useSynced(o.lineHeight || 1.16);
  const [strokeColor, setStrokeColor] = useSynced(toHex(o.stroke, '#000000'));
  const [strokeW, setStrokeW] = useSynced(o.stroke ? o.strokeWidth || 0 : 0);
  const sh = o.shadow instanceof fabric.Shadow ? o.shadow : null;
  const [shColor, setShColor] = useSynced(sh ? toHex(sh.color) : '#000000');
  const [shBlur, setShBlur] = useSynced(sh ? sh.blur || 0 : 10);
  const [shX, setShX] = useSynced(sh ? sh.offsetX || 0 : 4);
  const [shY, setShY] = useSynced(sh ? sh.offsetY || 0 : 4);
  const hasBg = !!o.textBackgroundColor;
  const [bgColor, setBgColor] = useSynced(toHex(o.textBackgroundColor, '#ffeb3b'));
  const [opacity, setOpacity] = useSynced(Math.round((o.opacity ?? 1) * 100));
  const bold = isBoldWeight(o.fontWeight);
  const italic = o.fontStyle === 'italic';
  const upper = !!o.erData?.upper;

  const applyShadow = (on: boolean, s: { color: string; blur: number; x: number; y: number }, save = false) =>
    set(
      { shadow: on ? new fabric.Shadow({ color: s.color, blur: s.blur, offsetX: s.x, offsetY: s.y }) : null },
      save,
    );
  const shadowNow = { color: shColor, blur: shBlur, x: shX, y: shY };

  const toggleBold = async () => {
    const w = bold ? 'normal' : 'bold';
    await Promise.all(targets.map((t) => ensureFont(t.fontFamily, w, t.fontStyle)));
    set({ fontWeight: w }, true);
    refreshTexts();
    editor.bumpSelection();
  };
  const toggleItalic = async () => {
    const st = italic ? 'normal' : 'italic';
    await Promise.all(targets.map((t) => ensureFont(t.fontFamily, t.fontWeight, st)));
    set({ fontStyle: st }, true);
    refreshTexts();
    editor.bumpSelection();
  };
  const toggleUpperCase = () => {
    const on = !upper;
    targets.forEach((t) => {
      const r = toggleUpper(t.text, t.erData, on);
      t.set('text', r.text);
      t.erData = r.data;
      t.initDimensions();
      t.setCoords();
      t.dirty = true;
    });
    editor.canvas.requestRenderAll();
    editor.commit();
    editor.bumpSelection();
  };

  // Mientras carga la fuente elegida, el selector ya la muestra (el texto cambia cuando llega, bien medido).
  const [pending, setPending] = useState<{ obj: TextObj; font: string } | null>(null);
  const pendingFont = pending?.obj === o ? pending.font : null;
  const shownFamily = pendingFont ?? family;

  const fontOptions: string[] = FONTS.includes(family as (typeof FONTS)[number])
    ? [...FONTS]
    : [...FONTS, family];

  return (
    <Stack className="gap-3">
      <TextField
        label="Contenido"
        multiline
        value={text}
        onChange={(v) => {
          setText(v);
          set({ text: v });
        }}
        onCommit={commit}
      />
      <Field label="Fuente">
        <select
          aria-label="Fuente"
          className="min-h-[38px] w-full rounded-lg border border-line bg-panel2 px-2.5 py-2 text-base"
          value={shownFamily}
          style={{ fontFamily: `"${shownFamily}"${FONT_FALLBACK}` }}
          onChange={(e) => {
            const f = e.target.value;
            setPending({ obj: o, font: f });
            void applyFont(targets.slice(), f).then((applied) => {
              if (!applied) return;
              setPending(null);
              editor.commit();
              editor.bumpSelection();
            });
          }}
        >
          {fontOptions.map((f) => (
            <option key={f} value={f} style={{ fontFamily: `"${f}"${FONT_FALLBACK}` }}>
              {f}
            </option>
          ))}
        </select>
      </Field>
      {pendingFont && pendingFont !== family && (
        <p className="m-0 -mt-1.5 text-xs text-muted" aria-live="polite">
          Cargando la fuente {pendingFont}…
        </p>
      )}
      <Slider
        label="Tamaño"
        min={6}
        max={sizeMax}
        value={size}
        format={(v) => `${v} px`}
        onChange={(v) => {
          setSize(v);
          // Si el texto fue escalado con las esquinas, se "hornea" la escala al cambiar el tamaño.
          targets.forEach((t) => {
            if (t.scaleX !== 1 || t.scaleY !== 1) t.set({ width: t.width * t.scaleX, scaleX: 1, scaleY: 1 });
          });
          set({ fontSize: v });
        }}
        onCommit={commit}
      />
      <Grid>
        <ColorField
          label="Color"
          value={color}
          onChange={(v) => {
            setColor(v);
            set({ fill: v });
          }}
          onCommit={commit}
        />
        <Group label="Estilo">
          <div className="grid grid-cols-4 gap-1.5">
            <Toggle
              title="Negrita"
              pressed={bold}
              onClick={() => void toggleBold()}
              style={{ fontWeight: 800 }}
            >
              N
            </Toggle>
            <Toggle
              title="Cursiva"
              pressed={italic}
              onClick={() => void toggleItalic()}
              style={{ fontStyle: 'italic', fontFamily: 'Georgia,serif' }}
            >
              K
            </Toggle>
            <Toggle
              title="Subrayado"
              pressed={!!o.underline}
              onClick={() => {
                set({ underline: !o.underline }, true);
                editor.bumpSelection();
              }}
              style={{ textDecoration: 'underline' }}
            >
              S
            </Toggle>
            <Toggle title="Mayúsculas" pressed={upper} onClick={toggleUpperCase} style={{ fontSize: 11 }}>
              AA
            </Toggle>
          </div>
        </Group>
      </Grid>
      <DocumentSwatches
        current={color}
        max={6}
        onPick={(c) => {
          setColor(c);
          set({ fill: c }, true);
          editor.bumpSelection();
        }}
      />
      <Group label="Alineación">
        <Chips<Align>
          label="Alineación"
          options={ALIGNS}
          value={(o.textAlign as Align) || 'left'}
          onChange={(v) => {
            set({ textAlign: v }, true);
            editor.bumpSelection();
          }}
        />
      </Group>
      <Slider
        label="Espaciado entre letras"
        min={-100}
        max={800}
        step={5}
        value={spacing}
        format={(v) => `${(v / 1000).toFixed(2)} em`}
        onChange={(v) => {
          setSpacing(v);
          set({ charSpacing: v });
        }}
        onCommit={commit}
      />
      <Slider
        label="Interlineado"
        min={0.6}
        max={3}
        step={0.05}
        value={lineH}
        format={(v) => v.toFixed(2)}
        onChange={(v) => {
          setLineH(v);
          set({ lineHeight: v });
        }}
        onCommit={commit}
      />
      <Section title="Contorno">
        <Grid>
          <ColorField
            label="Color"
            value={strokeColor}
            onChange={(v) => {
              setStrokeColor(v);
              if (strokeW > 0) set({ stroke: v });
            }}
            onCommit={(v) => {
              if (strokeW > 0) set({ stroke: v }, true);
            }}
          />
          <Slider
            label="Grosor"
            min={0}
            max={40}
            step={0.5}
            value={strokeW}
            format={(v) => `${v} px`}
            onChange={(v) => {
              setStrokeW(v);
              set({
                strokeWidth: v,
                stroke: v > 0 ? strokeColor : null,
                paintFirst: 'stroke',
                strokeLineJoin: 'round',
              });
            }}
            onCommit={commit}
          />
        </Grid>
      </Section>
      <Section title="Sombra">
        <Stack>
          <Check
            label="Agregar sombra"
            checked={!!sh}
            onChange={(on) => {
              applyShadow(on, shadowNow, true);
              editor.bumpSelection();
            }}
          />
          {sh && (
            <>
              <Grid>
                <ColorField
                  label="Color"
                  value={shColor}
                  onChange={(v) => {
                    setShColor(v);
                    applyShadow(true, { ...shadowNow, color: v });
                  }}
                  onCommit={commit}
                />
                <Slider
                  label="Desenfoque"
                  min={0}
                  max={80}
                  value={shBlur}
                  onChange={(v) => {
                    setShBlur(v);
                    applyShadow(true, { ...shadowNow, blur: v });
                  }}
                  onCommit={commit}
                />
              </Grid>
              <Grid>
                <Slider
                  label="Desplazamiento X"
                  min={-60}
                  max={60}
                  value={shX}
                  onChange={(v) => {
                    setShX(v);
                    applyShadow(true, { ...shadowNow, x: v });
                  }}
                  onCommit={commit}
                />
                <Slider
                  label="Desplazamiento Y"
                  min={-60}
                  max={60}
                  value={shY}
                  onChange={(v) => {
                    setShY(v);
                    applyShadow(true, { ...shadowNow, y: v });
                  }}
                  onCommit={commit}
                />
              </Grid>
            </>
          )}
        </Stack>
      </Section>
      <Section title="Fondo del texto">
        <Stack>
          <Check
            label="Resaltar con color"
            checked={hasBg}
            onChange={(on) => {
              set({ textBackgroundColor: on ? bgColor : '' }, true);
              editor.bumpSelection();
            }}
          />
          {hasBg && (
            <ColorField
              label="Color de fondo"
              value={bgColor}
              onChange={(v) => {
                setBgColor(v);
                set({ textBackgroundColor: v });
              }}
              onCommit={commit}
            />
          )}
        </Stack>
      </Section>
      <Slider
        label="Opacidad"
        value={opacity}
        format={(v) => `${v}%`}
        onChange={(v) => {
          setOpacity(v);
          set({ opacity: v / 100 });
        }}
        onCommit={commit}
      />
    </Stack>
  );
}

const ADD_BUTTONS: readonly { kind: AddKind; label: string; className: string }[] = [
  {
    kind: 'title',
    label: 'Agregar un título',
    className: 'min-h-[52px] font-display text-[22px] font-extrabold',
  },
  {
    kind: 'subtitle',
    label: 'Agregar un subtítulo',
    className: 'min-h-[44px] font-display text-base font-semibold',
  },
  { kind: 'body', label: 'Agregar texto de cuerpo', className: 'text-[13px] font-normal' },
];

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
  const targets = textsIn(active);
  const has = targets.length > 0;
  const top = useRef<HTMLDivElement>(null);

  // Con un texto elegido, sus controles van primero (en el celular no hay que bajar para encontrarlos).
  useEffect(() => {
    if (has) top.current?.parentElement?.scrollTo?.({ top: 0 });
  }, [has]);

  // Mientras se escribe sobre el lienzo o se escala el texto, se actualizan los controles.
  useEffect(() => {
    if (!editor.mounted) return;
    const c = editor.canvas;
    const bump = () => editor.bumpSelection();
    const offText = c.on('text:changed', bump);
    const offScale = c.on('object:scaling', (e) => {
      if (textsIn(e.target).length) bump();
    });
    return () => {
      offText();
      offScale();
    };
  }, []);

  const selected = (
    <Section title="Texto seleccionado">
      {has ? (
        <TextControls targets={targets} />
      ) : (
        <Hint>
          Seleccioná un texto del diseño para cambiar su fuente, color, contorno y más. Para escribir, hacé
          doble clic sobre el texto (en el celular, tocalo y volvé a tocarlo).
        </Hint>
      )}
    </Section>
  );

  return (
    <div ref={top}>
      {has && selected}
      <Section title="Agregar texto">
        <Stack>
          {ADD_BUTTONS.map((b) => (
            <button
              key={b.kind}
              type="button"
              onClick={() => {
                const { text, props } = addButtonProps(b.kind, scale(), editor.width);
                void addText(text, props);
              }}
              className={cx(
                'inline-flex min-h-[38px] w-full items-center justify-start rounded-[9px] border border-line bg-panel2 px-3.5 text-left hover:border-[#44444f]',
                b.className,
              )}
            >
              {b.label}
            </button>
          ))}
        </Stack>
      </Section>
      <Section title="Estilos de texto">
        <Grid cols={3}>
          {TEXT_PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              title={`Agregar estilo ${p.name}`}
              aria-label={`Agregar estilo ${p.name}`}
              onClick={() => void addText(p.text.trim(), presetProps(p, scale()))}
              style={{ background: p.bg }}
              className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-[10px] border border-line p-1 text-center leading-[1.1] whitespace-nowrap hover:border-accent"
            >
              <span style={p.css}>{p.text}</span>
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-1.5 py-0.5 text-left text-[10px] font-semibold text-white">
                {p.name}
              </span>
            </button>
          ))}
        </Grid>
      </Section>
      {!has && selected}
    </div>
  );
}
