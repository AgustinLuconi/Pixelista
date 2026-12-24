import { useCallback, useRef, useState } from 'react';
import { editor } from '@/core/editor';
import { useEditorEvent } from '@/core/hooks';
import { openImages } from '@/core/open-images';
import { uiActions, useUI } from '@/core/store';
import { CATEGORIES, TEMPLATES, type TemplateDef } from '@/features/templates/library';
import { templateRatio } from '@/features/templates/ratios';
import { askSize, SIZES } from '@/features/templates/sizes';
import { TemplateTile } from '@/features/templates/TemplateTile';
import { applyTemplate } from '@/features/templates/templates';
import { useLazyThumb } from '@/features/templates/useLazyThumb';
import { cx } from '@/ui/cx';
import { Icon } from '@/ui/icons';
import { Button, Chips } from '@/ui/kit';
import { blankCanvas } from './homeActions';

const h2 = 'm-0 font-display text-[32px] leading-tight font-bold tracking-tight max-md:text-[26px]';
const block =
  'flex rounded-3xl p-6 text-left transition-transform hover:-translate-y-1 max-md:rounded-2xl max-md:p-4.5';
const blockTitle = 'font-display text-[25px] leading-[1.08] font-bold tracking-tight max-md:text-[21px]';
const SIZE_COLORS = ['bg-pink', 'bg-sun', 'bg-mint', 'bg-white'] as const;
const FEW_SIZES = 8;

const heroTemplate = (id: string) => TEMPLATES.find((t) => t.id === id);

/** Miniatura de adorno, torcida, dentro del bloque de plantillas. */
function HeroThumb({ tpl, className }: { tpl: TemplateDef; className: string }) {
  const { ref, thumb } = useLazyThumb<HTMLSpanElement>(tpl);
  return (
    <span
      ref={ref}
      // Con el alto reservado, la miniatura se carga aunque parte quede afuera del bloque.
      style={{ aspectRatio: templateRatio(tpl) }}
      className={cx('absolute block overflow-hidden rounded-xl', className)}
    >
      {thumb && <img src={thumb} alt="" className="block w-full animate-pop" />}
    </span>
  );
}

function Templates() {
  const [cat, setCat] = useState<(typeof CATEGORIES)[number][0]>('all');
  const list = TEMPLATES.filter((t) => cat === 'all' || t.cat === cat);
  return (
    <section id="portada-plantillas" className="grid scroll-mt-6 gap-6 max-md:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className={h2}>Plantillas</h2>
        <div className="max-md:w-full">
          <Chips scroll label="Categorías de la portada" options={CATEGORIES} value={cat} onChange={setCat} />
        </div>
      </div>
      <div className="columns-[220px] gap-5 max-md:columns-2 max-md:gap-3">
        {list.map((t) => (
          <TemplateTile
            key={t.id}
            natural
            tpl={t}
            onPick={() => void applyTemplate(t).then(() => uiActions.setHomeOpen(false))}
          />
        ))}
      </div>
    </section>
  );
}

function Sizes() {
  const [all, setAll] = useState(false);
  return (
    <section className="grid gap-6 max-md:gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className={h2}>Tamaños</h2>
        <Button onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver los ${SIZES.length} tamaños`}</Button>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(136px,1fr))] gap-x-5 gap-y-7">
        {(all ? SIZES : SIZES.slice(0, FEW_SIZES)).map((s, i) => {
          const k = Math.min(100 / s.h, 130 / s.w);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => askSize(s)}
              className="group grid content-start gap-3 text-left"
            >
              <span className="flex h-[100px] items-end">
                <span
                  style={{ width: s.w * k, height: s.h * k }}
                  className={cx(
                    'rounded-lg transition-transform group-hover:-translate-y-1',
                    SIZE_COLORS[i % SIZE_COLORS.length],
                  )}
                />
              </span>
              <span className="grid gap-0.5">
                <b className="text-[15px] leading-tight font-semibold">{s.name}</b>
                <small className="text-[13px] text-muted tabular-nums">
                  {s.w} × {s.h} px
                </small>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function HomeContent() {
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  useUI((s) => s.docRev);
  const hasDesign = editor.mounted && editor.canvas.getObjects().length > 0;
  // Una foto pegada, arrastrada o abierta desde la barra también entra al lienzo: se vuelve a él.
  useEditorEvent(
    'object-added',
    useCallback(() => uiActions.setHomeOpen(false), []),
  );

  const open = (files: File[]) => {
    if (!files.some((f) => f.type.startsWith('image/'))) return;
    blankCanvas();
    void openImages(files);
  };
  const [party, offer, howto] = ['inv-infantil', 'promo-50', 'yt-tutorial'].map(heroTemplate);

  return (
    <div
      ref={scrollRef}
      data-testid="welcome"
      role="region"
      aria-label="Empezar un diseño"
      className="z-20 col-start-2 -col-end-1 row-start-2 overflow-x-hidden overflow-y-auto bg-bg max-md:col-start-1 max-md:row-end-5"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        open([...(e.dataTransfer?.files ?? [])]);
      }}
    >
      <div className="mx-auto grid max-w-[1280px] gap-16 px-8 pt-5 pb-16 max-md:gap-10 max-md:px-4 max-md:pt-3">
        <section className="grid gap-7 max-md:gap-4">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <h1 className="m-0 font-display text-[clamp(50px,6.6vw,96px)] leading-[0.98] font-extrabold tracking-[-0.035em]">
              ¿Qué querés crear?
            </h1>
            {hasDesign && (
              <Button className="min-h-12 px-5" onClick={() => uiActions.setHomeOpen(false)}>
                Seguir con tu diseño
              </Button>
            )}
          </div>
          <div className="grid grid-cols-[1.45fr_1fr] gap-4 max-lg:grid-cols-1 max-md:gap-2.5">
            <button
              type="button"
              onClick={() =>
                scrollRef.current
                  ?.querySelector('#portada-plantillas')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="relative flex min-h-[380px] flex-col justify-end overflow-hidden rounded-3xl bg-pink p-8 text-left text-[#1c0710] transition-transform hover:-translate-y-1 max-md:min-h-[196px] max-md:rounded-2xl max-md:p-5"
            >
              {howto && (
                <HeroThumb
                  tpl={howto}
                  className="top-8 -right-8 w-[52%] rotate-[5deg] max-md:top-3 max-md:hidden"
                />
              )}
              {party && (
                <HeroThumb
                  tpl={party}
                  className="-top-8 right-[39%] w-[25%] -rotate-[7deg] max-md:right-[31%] max-md:w-[30%]"
                />
              )}
              {offer && (
                <HeroThumb
                  tpl={offer}
                  className="right-[8%] -bottom-5 w-[28%] -rotate-[4deg] max-md:-right-4 max-md:-bottom-3 max-md:w-[40%] max-md:rotate-[6deg]"
                />
              )}
              <span className="relative max-w-[42%] font-display text-[clamp(28px,3vw,42px)] leading-[1.02] font-bold tracking-tight">
                Usar una plantilla
              </span>
              <span className="relative mt-2.5 max-w-[46%] text-[17px] font-medium max-md:hidden">
                Miniaturas, posts, historias…
              </span>
            </button>
            <div className="grid grid-cols-2 gap-4 max-md:gap-2.5">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className={cx(
                  block,
                  'col-span-2 min-h-[180px] items-end justify-between gap-4 bg-sun text-[#1f1804] max-md:min-h-[112px]',
                )}
              >
                <span className="grid gap-1.5">
                  <span className="font-display text-[32px] leading-[1.05] font-bold tracking-tight max-md:text-[24px]">
                    Subir una foto
                  </span>
                  <span className="text-base font-medium pointer-coarse:hidden">
                    O arrastrala y soltala acá
                  </span>
                </span>
                <Icon name="upload" className="size-13 self-start max-md:size-9" />
              </button>
              <button
                type="button"
                onClick={() => {
                  blankCanvas();
                  uiActions.openTool('text');
                }}
                className={cx(
                  block,
                  'min-h-[180px] flex-col justify-between gap-3 bg-mint text-[#05231a] max-md:min-h-[128px]',
                )}
              >
                <Icon name="text" className="size-10 max-md:size-8" />
                <span className={blockTitle}>Empezar con un texto</span>
              </button>
              <button
                type="button"
                onClick={blankCanvas}
                className={cx(
                  block,
                  'min-h-[180px] flex-col justify-between gap-3 bg-white text-bg max-md:min-h-[128px]',
                )}
              >
                <Icon name="plus" className="size-10 max-md:size-8" />
                <span className="grid gap-1">
                  <span className={blockTitle}>Lienzo en blanco</span>
                  <span className="text-[13px] font-medium text-[#5a5163]">1080 × 1080 px</span>
                </span>
              </button>
            </div>
          </div>
          <p className="m-0 flex items-center gap-2.5 text-[15px] text-muted">
            <Icon name="lock" className="size-5 text-mint" />
            Todo se hace en tu navegador: tus fotos no se suben a ningún lado.
          </p>
        </section>
        <Sizes />
        <Templates />
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        tabIndex={-1}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          open(files);
        }}
      />
    </div>
  );
}

/** Portada: los caminos para empezar, los tamaños y todas las plantillas. Se monta solo cuando está abierta. */
export function Home() {
  const open = useUI((s) => s.homeOpen);
  return open ? <HomeContent /> : null;
}
