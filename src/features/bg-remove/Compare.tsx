import { useEffect, useRef, useState } from 'react';
import { editor } from '@/core/editor';
import { createCanvas, ctx2d } from '@/core/util';
import { fitSize } from '@/lib/ai/mask';
import type { Img } from './engine';
import type { Fill } from './state';

const SIDE = 640;

/** Vista previa con un control que descubre la foto original de un lado y el recorte del otro. */
export function Compare({ img, originalSrc, fill }: { img: Img; originalSrc: string; fill: Fill }) {
  const [split, setSplit] = useState(50);
  const host = useRef<HTMLDivElement>(null);
  const element = (img._originalElement ?? img.getElement()) as HTMLImageElement | HTMLCanvasElement;
  const w = element instanceof HTMLImageElement ? element.naturalWidth : element.width;
  const h = element instanceof HTMLImageElement ? element.naturalHeight : element.height;

  // Copia chica del recorte: se rehace cuando cambia la imagen (borde, pincel, deshacer).
  useEffect(() => {
    const full = editor.getImageCanvas(img);
    const c = createCanvas(...fitSize(full.width, full.height, SIDE));
    ctx2d(c).drawImage(full, 0, 0, c.width, c.height);
    host.current?.replaceChildren(c);
  }, [img, element]);

  return (
    <div className="grid gap-2" data-testid="bg-compare">
      <div
        className="checker relative mx-auto h-60 max-w-full max-md:h-36 overflow-hidden rounded-xl"
        style={{ aspectRatio: w / h }}
      >
        {fill.mode === 'color' && <div className="absolute inset-0" style={{ background: fill.color }} />}
        {fill.mode === 'blur' && (
          <img
            src={originalSrc}
            alt=""
            className="absolute inset-0 size-full scale-110 object-fill blur-md"
          />
        )}
        <div
          ref={host}
          className="absolute inset-0 [&>canvas]:block [&>canvas]:size-full"
          style={{ clipPath: `inset(0 0 0 ${split}%)` }}
        />
        <img
          src={originalSrc}
          alt=""
          className="absolute inset-0 size-full object-fill"
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
        />
        <span
          className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-accent"
          style={{ left: `${split}%` }}
        />
      </div>
      <label className="flex items-center gap-3 text-[13px] font-semibold">
        Antes
        <input
          type="range"
          aria-label="Comparar antes y después"
          className="h-7 flex-1"
          min={0}
          max={100}
          value={split}
          onChange={(e) => setSplit(Number(e.target.value))}
        />
        Después
      </label>
    </div>
  );
}
