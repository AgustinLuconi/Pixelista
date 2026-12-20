import { useEffect, useRef } from 'react';
import { editor } from '@/core/editor';
import { openImages } from '@/core/open-images';
import { useUI } from '@/core/store';

/** Área central con el lienzo. Acepta imágenes arrastradas. */
export function Stage({ onReady }: { onReady: () => void }) {
  const stageRef = useRef<HTMLElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const { width, height } = useUI();

  useEffect(() => {
    if (!stageRef.current || !paperRef.current) return;
    editor.mount(paperRef.current, stageRef.current);
    onReady();
  }, [onReady]);

  return (
    <main
      ref={stageRef}
      className="stage-dots relative overflow-auto [grid-area:stage]"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void openImages([...(e.dataTransfer?.files ?? [])]);
      }}
    >
      <div className="grid min-h-full min-w-full place-items-center p-8 max-md:p-3.5">
        <div ref={paperRef} id="paper" className="checker shadow-[0_10px_40px_rgba(0,0,0,.55)]" />
      </div>
      <div
        data-testid="size-badge"
        className="pointer-events-none sticky bottom-3 left-3 -mt-10 ml-3 inline-block rounded-full bg-rail/85 px-2.5 py-1 text-xs text-muted tabular-nums"
      >
        {width} × {height} px
      </div>
    </main>
  );
}
