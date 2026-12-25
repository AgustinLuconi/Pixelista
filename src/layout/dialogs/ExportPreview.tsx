import { useEffect, useRef } from 'react';
import { editor } from '@/core/editor';
import { cx } from '@/ui/cx';

const SIDE = 720;

/** Cómo va a salir el archivo y qué medida final tiene. */
export function ExportPreview({ mult, transparent }: { mult: number; transparent: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const multiplier = Math.min(1, SIDE / Math.max(editor.width, editor.height));
    host.current?.replaceChildren(editor.renderToCanvas({ multiplier, transparent }));
  }, [transparent]);
  const ratio = editor.width / editor.height;
  return (
    <div className="flex flex-col justify-between gap-5 rounded-2xl bg-pink p-6 text-[#1c0710] max-md:flex-row max-md:items-center max-md:justify-start max-md:p-4">
      <div className="grid flex-1 place-items-center max-md:flex-none">
        <div
          ref={host}
          className={cx(
            '[&>canvas]:block [&>canvas]:size-full overflow-hidden rounded-lg shadow-[0_14px_32px_rgb(28_7_16/0.35)] max-w-full [--h:300px] max-md:max-w-[150px] max-md:[--h:84px]',
            transparent && 'checker',
          )}
          style={{ aspectRatio: ratio, width: `calc(var(--h) * ${ratio})` }}
        />
      </div>
      <div>
        <div className="text-sm font-semibold">Tamaño final</div>
        <div className="font-display text-[26px] leading-tight font-bold tabular-nums max-md:text-xl">
          {Math.round(editor.width * mult)} × {Math.round(editor.height * mult)} px
        </div>
      </div>
    </div>
  );
}
