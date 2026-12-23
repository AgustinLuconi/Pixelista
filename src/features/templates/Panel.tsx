// Herramienta "Diseños": plantillas originales, tamaños listos y marcos para fotos.
import { useEffect, useRef, useState } from 'react';
import { editor } from '@/core/editor';
import { useSelection } from '@/core/hooks';
import { SIZE_PRESETS } from '@/core/presets';
import { uiActions } from '@/core/store';
import { fillFrame, isFrame, photoOf } from '@/lib/photofit';
import { Icon } from '@/ui/icons';
import { Button, Chips, Empty, FileButton, Hint, Section, Stack } from '@/ui/kit';
import {
  CATEGORIES,
  EXTRA_SIZES,
  TEMPLATES,
  type CategoryId,
  type SizeDef,
  type TemplateDef,
} from './library';
import { PhotoControls } from './PhotoControls';
import { matchesSearch } from './search';
import { useScrollIntoViewOnShow } from './useScrollOnShow';
import { addFrame, applyTemplate, cachedThumb, renderThumb, startBlank } from './templates';

type Cat = 'all' | CategoryId;
/** Categoría elegida (sobrevive al cambiar de herramienta). */
let lastCat: Cat = 'all';

const SIZES: readonly SizeDef[] = [...SIZE_PRESETS, ...EXTRA_SIZES];

function askSize(p: SizeDef) {
  if (!editor.canvas.getObjects().length) {
    editor.resize(p.w, p.h);
    editor.toast(`Tamaño: ${p.name}`);
    return;
  }
  uiActions.dialog(
    p.name,
    <Hint>
      {p.w} × {p.h} px. ¿Querés empezar un diseño en blanco o adaptar el que tenés? Las dos opciones se pueden
      deshacer.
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
          startBlank(p.w, p.h);
        },
      },
    ],
  );
}

/** Miniatura de una plantilla: se dibuja recién cuando el mosaico está por aparecer en pantalla. */
function useLazyThumb(tpl: TemplateDef) {
  const ref = useRef<HTMLButtonElement>(null);
  const [thumb, setThumb] = useState(() => cachedThumb(tpl.id));
  useEffect(() => {
    if (thumb) return;
    let alive = true;
    const load = () =>
      renderThumb(tpl).then(
        (url) => alive && setThumb(url),
        (e: unknown) => console.error(e),
      );
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      void load();
      return () => {
        alive = false;
      };
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          void load();
        }
      },
      // Dentro del panel que se desplaza, se adelantan las que están por aparecer.
      { root: el.closest('.overflow-y-auto'), rootMargin: '240px 0px' },
    );
    io.observe(el);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [tpl, thumb]);
  return { ref, thumb };
}

function TemplateTile({ tpl }: { tpl: TemplateDef }) {
  const { ref, thumb } = useLazyThumb(tpl);
  return (
    <button
      ref={ref}
      type="button"
      title={`Usar plantilla: ${tpl.name}`}
      data-id={tpl.id}
      onClick={() => void applyTemplate(tpl)}
      className="group grid min-w-0 gap-1.5 text-left"
    >
      <span className="grid aspect-[4/3] place-items-center overflow-hidden rounded-[10px] border border-line bg-panel2 group-hover:border-accent group-focus-visible:border-accent">
        {thumb ? (
          <img
            src={thumb}
            alt=""
            decoding="async"
            className="block max-h-full max-w-full object-contain shadow-[0_2px_8px_rgba(0,0,0,.35)]"
          />
        ) : (
          <i data-wait="" className="size-5 animate-spin rounded-full border-2 border-line border-t-accent" />
        )}
      </span>
      <span className="truncate text-xs font-semibold text-muted">{tpl.name}</span>
    </button>
  );
}

const CAT_NAMES = new Map<Cat, string>(CATEGORIES);

function Gallery({ cat, query }: { cat: Cat; query: string }) {
  // Al buscar se mira en todas las categorías.
  const searching = !!query.trim();
  const list = TEMPLATES.filter((t) =>
    searching ? matchesSearch(query, [t.name, CAT_NAMES.get(t.cat) ?? '']) : cat === 'all' || t.cat === cat,
  );
  if (!list.length) return <Empty>No hay plantillas con ese nombre. Probá con otra palabra.</Empty>;
  return (
    <div className="grid grid-cols-2 items-start gap-2.5">
      {list.map((t) => (
        <TemplateTile key={t.id} tpl={t} />
      ))}
    </div>
  );
}

export function Panel() {
  const sel = useSelection();
  const [cat, setCatState] = useState<Cat>(lastCat);
  const [query, setQuery] = useState('');
  const setCat = (c: Cat) => {
    lastCat = c;
    setQuery('');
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
          <label className="flex min-h-11 items-center gap-2.5 rounded-[10px] border border-line bg-panel2 px-3 text-muted focus-within:border-accent">
            <Icon name="search" />
            <input
              type="search"
              aria-label="Buscar plantillas"
              placeholder="Buscar plantillas"
              className="w-full bg-transparent text-base text-ink outline-none placeholder:text-muted"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <Chips
            scroll
            label="Categorías"
            options={CATEGORIES}
            value={query.trim() ? null : cat}
            onChange={setCat}
          />
          <Gallery cat={cat} query={query} />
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
            Tocá un marco y elegí "Poner foto" en la barra (o hacé doble clic) para poner tu foto adentro.
          </Hint>
        </Stack>
      </Section>
    </>
  );
}
