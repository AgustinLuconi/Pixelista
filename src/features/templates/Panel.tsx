// Herramienta "Diseños": plantillas originales, tamaños listos y marcos para fotos.
import { useEffect, useState } from 'react';
import { editor } from '@/core/editor';
import { useSelection } from '@/core/hooks';
import { SIZE_PRESETS } from '@/core/presets';
import { uiActions } from '@/core/store';
import { fillFrame, isFrame, photoOf } from '@/lib/photofit';
import { Button, Chips, FileButton, Hint, Section, Stack } from '@/ui/kit';
import {
  CATEGORIES,
  EXTRA_SIZES,
  TEMPLATES,
  type CategoryId,
  type SizeDef,
  type TemplateDef,
} from './library';
import { PhotoControls } from './PhotoControls';
import { useScrollIntoViewOnShow } from './useScrollOnShow';
import { addFrame, applyTemplate, cachedThumb, renderThumb } from './templates';

type Cat = 'all' | CategoryId;
/** Categoría elegida (sobrevive al cambiar de herramienta). */
let lastCat: Cat = 'all';

const SIZES: readonly SizeDef[] = [...SIZE_PRESETS, ...EXTRA_SIZES];

function askApply(tpl: TemplateDef) {
  if (!editor.canvas.getObjects().length) return void applyTemplate(tpl);
  uiActions.dialog(
    '¿Reemplazar el diseño?',
    <Hint>
      La plantilla reemplaza lo que tenés en el lienzo. Si te arrepentís, podés deshacer con Ctrl+Z.
    </Hint>,
    [
      { label: 'Cancelar', onClick: (close) => close() },
      {
        label: 'Usar plantilla',
        primary: true,
        onClick: (close) => {
          close();
          void applyTemplate(tpl);
        },
      },
    ],
  );
}

function askSize(p: SizeDef) {
  if (!editor.canvas.getObjects().length) {
    editor.resize(p.w, p.h);
    editor.toast(`Tamaño: ${p.name}`);
    return;
  }
  uiActions.dialog(
    p.name,
    <Hint>
      {p.w} × {p.h} px. ¿Querés empezar un diseño en blanco o adaptar el que tenés?
    </Hint>,
    [
      { label: 'Cancelar', onClick: (close) => close() },
      {
        label: 'Adaptar el actual',
        onClick: (close) => {
          close();
          editor.resize(p.w, p.h, { scaleContent: true });
        },
      },
      {
        label: 'Empezar en blanco',
        primary: true,
        onClick: (close) => {
          close();
          editor.newDesign(p.w, p.h, '#ffffff');
        },
      },
    ],
  );
}

function TemplateTile({ tpl, thumb }: { tpl: TemplateDef; thumb: string | undefined }) {
  return (
    <button
      type="button"
      title={`Usar plantilla: ${tpl.name}`}
      data-id={tpl.id}
      onClick={() => askApply(tpl)}
      className="group grid gap-1.5 text-left"
    >
      <span className="grid aspect-[4/3] place-items-center overflow-hidden rounded-[10px] border border-line bg-panel2 group-hover:border-accent group-focus-visible:border-accent">
        {thumb ? (
          <img
            src={thumb}
            alt=""
            className="block max-h-full max-w-full object-contain shadow-[0_2px_8px_rgba(0,0,0,.35)]"
          />
        ) : (
          <i data-wait="" className="size-5 animate-spin rounded-full border-2 border-line border-t-accent" />
        )}
      </span>
      <span className="text-xs font-semibold text-muted">{tpl.name}</span>
    </button>
  );
}

/** Galería que dibuja las miniaturas que faltan de a una, sin trabar la interfaz. */
function Gallery({ cat }: { cat: Cat }) {
  const list = TEMPLATES.filter((t) => cat === 'all' || t.cat === cat);
  const [, setRev] = useState(0);
  useEffect(() => {
    let alive = true;
    void (async () => {
      for (const t of TEMPLATES.filter((x) => cat === 'all' || x.cat === cat)) {
        if (!alive) return;
        if (cachedThumb(t.id)) continue;
        try {
          await renderThumb(t);
        } catch (e) {
          console.error(e);
          continue;
        }
        if (alive) setRev((r) => r + 1);
        await new Promise((r) => requestAnimationFrame(r));
      }
    })();
    return () => {
      alive = false;
    };
  }, [cat]);
  return (
    <div className="grid grid-cols-2 items-start gap-2.5">
      {list.map((t) => (
        <TemplateTile key={t.id} tpl={t} thumb={cachedThumb(t.id)} />
      ))}
    </div>
  );
}

export function Panel() {
  const sel = useSelection();
  const [cat, setCatState] = useState<Cat>(lastCat);
  const setCat = (c: Cat) => {
    lastCat = c;
    setCatState(c);
  };
  const frame = isFrame(sel) && sel.erRole === 'image-slot' ? sel : null;
  const frameRef = useScrollIntoViewOnShow(!!frame);

  return (
    <>
      {frame && (
        <div ref={frameRef}>
          <Section title="Marco seleccionado">
            <Stack>
              <Hint>
                {photoOf(frame)
                  ? 'Este marco ya tiene foto: subí otra para reemplazarla.'
                  : 'Subí una foto y se acomoda sola dentro del marco.'}
              </Hint>
              <FileButton
                primary
                onFiles={(files) => {
                  const f = files[0];
                  if (f) void fillFrame(frame, f);
                }}
              >
                Poner foto en este marco
              </FileButton>
            </Stack>
          </Section>
        </div>
      )}
      <PhotoControls />
      <Section title="Plantillas">
        <Stack>
          <div className="[&_button]:flex-none">
            <Chips label="Categorías" options={CATEGORIES} value={cat} onChange={setCat} />
          </div>
          <Gallery cat={cat} />
        </Stack>
      </Section>
      <Section title="Tamaños">
        <div className="grid grid-cols-2 gap-2">
          {SIZES.map((p) => (
            <button
              key={p.id}
              type="button"
              title={`${p.name}: ${p.w} × ${p.h} px`}
              onClick={() => askSize(p)}
              className="flex flex-col items-start gap-0.5 rounded-[10px] border border-line bg-panel2 px-3 py-2.5 text-left hover:border-accent"
            >
              <b className="text-[13px] font-semibold">{p.name}</b>
              <small className="text-muted tabular-nums">
                {p.w} × {p.h} px
              </small>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Marcos para fotos">
        <Stack>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => addFrame(false)}>Marco cuadrado</Button>
            <Button onClick={() => addFrame(true)}>Marco redondo</Button>
          </div>
          <Hint>
            Hacé doble clic en un marco (o seleccionalo y subí una imagen) para poner tu foto adentro.
          </Hint>
        </Stack>
      </Section>
    </>
  );
}
