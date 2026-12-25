// Herramienta "Diseños": plantillas originales, tamaños listos y marcos para fotos.
import { useState } from 'react';
import { useSelection } from '@/core/hooks';
import { fillFrame, isFrame, photoOf } from '@/lib/photofit';
import { Icon } from '@/ui/icons';
import { Button, Chips, Empty, FileButton, Hint, Section, Stack } from '@/ui/kit';
import { CATEGORIES, TEMPLATES, type CategoryId } from './library';
import { PhotoControls } from './PhotoControls';
import { matchesSearch } from './search';
import { askSize, SIZES } from './sizes';
import { TemplateTile } from './TemplateTile';
import { addFrame, applyTemplate } from './templates';
import { useScrollIntoViewOnShow } from './useScrollOnShow';

type Cat = 'all' | CategoryId;
/** Categoría elegida (sobrevive al cambiar de herramienta). */
let lastCat: Cat = 'all';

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
        <TemplateTile key={t.id} tpl={t} onPick={() => void applyTemplate(t)} />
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
          <label className="flex min-h-11 items-center gap-2.5 rounded-lg border border-transparent bg-panel2 px-3 text-muted focus-within:border-accent">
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
              className="flex flex-col items-start gap-0.5 rounded-lg border border-transparent bg-panel2 px-3 py-2.5 text-left hover:border-accent"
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
