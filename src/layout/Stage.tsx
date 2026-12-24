import { useEffect, useRef, useState } from 'react';
import { editor } from '@/core/editor';
import { openImages } from '@/core/open-images';
import { useUI } from '@/core/store';
import { SelectionToolbar } from './SelectionToolbar';
import { usePhone } from './phone';
import { pinchZoom, wheelZoom } from './zoom';

/** Área central con el lienzo. Acepta imágenes arrastradas, zoom con Ctrl + rueda y pellizco. */
export function Stage({ onReady }: { onReady: () => void }) {
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const width = useUI((s) => s.width);
  const height = useUI((s) => s.height);
  const phone = usePhone();
  const homeOpen = useUI((s) => s.homeOpen);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const stageEl = stageRef.current;
    // Los gestos se escuchan en todo el área (también sobre la barra y el tamaño), no solo en el lienzo.
    const st = rootRef.current;
    if (!stageEl || !st || !paperRef.current) return;
    editor.mount(paperRef.current, stageEl);
    onReady();

    // Ctrl/⌘ + rueda (y el pellizco del trackpad, que el navegador manda como rueda con Ctrl): zoom al puntero.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      editor.zoomAt(wheelZoom(editor.zoom, e.deltaY, e.deltaMode), e.clientX, e.clientY);
    };
    // Pellizco con dos dedos en pantallas táctiles.
    let pinch: { dist: number; zoom: number } | null = null;
    const touchInfo = (t: TouchList) => {
      const a = t[0]!;
      const b = t[1]!;
      return {
        dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        x: (a.clientX + b.clientX) / 2,
        y: (a.clientY + b.clientY) / 2,
      };
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      pinch = { dist: touchInfo(e.touches).dist, zoom: editor.zoom };
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const t = touchInfo(e.touches);
      editor.zoomAt(pinchZoom(pinch.zoom, pinch.dist, t.dist), t.x, t.y);
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null;
    };
    const cap = { capture: true };
    st.addEventListener('wheel', onWheel, { passive: false });
    // En captura, para enterarse del gesto antes que el lienzo de Fabric.
    st.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
    st.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    st.addEventListener('touchend', onTouchEnd, { capture: true, passive: true });
    st.addEventListener('touchcancel', onTouchEnd, { capture: true, passive: true });
    return () => {
      st.removeEventListener('wheel', onWheel);
      st.removeEventListener('touchstart', onTouchStart, cap);
      st.removeEventListener('touchmove', onTouchMove, cap);
      st.removeEventListener('touchend', onTouchEnd, cap);
      st.removeEventListener('touchcancel', onTouchEnd, cap);
    };
  }, [onReady]);

  const hasFiles = (e: React.DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files');

  return (
    <main
      ref={rootRef}
      inert={homeOpen}
      className="relative touch-pan-x touch-pan-y overflow-hidden rounded-t-3xl bg-stage [grid-area:stage] max-md:rounded-none"
      onDragOver={(e) => {
        e.preventDefault();
        if (hasFiles(e)) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      // Mantener apretado el lienzo no abre el menú del navegador ("Descargar imagen", etc.).
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest('#paper')) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void openImages([...(e.dataTransfer?.files ?? [])]);
      }}
    >
      <div
        ref={stageRef}
        className="stage-dots absolute inset-0 top-[72px] max-md:top-0 touch-pan-x touch-pan-y overflow-auto"
      >
        <div className="grid min-h-full min-w-full place-items-center p-8 max-md:p-3.5">
          <div ref={paperRef} id="paper" className="checker shadow-[0_10px_40px_rgba(0,0,0,.55)]" />
        </div>
      </div>
      {/* En el celular, las acciones y el tamaño van en PhoneBar, fuera del lienzo. */}
      {!phone && (
        <div className="absolute inset-x-3 top-3 z-10 flex h-14 items-center justify-center">
          <SelectionToolbar />
        </div>
      )}
      {!phone && (
        <div
          data-testid="size-badge"
          className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-bg/85 px-3 py-1.5 text-[13px] text-muted tabular-nums"
        >
          {width} × {height} px
        </div>
      )}
      {dragging && (
        <div className="pointer-events-none absolute inset-3 grid place-items-center rounded-2xl border-2 border-dashed border-accent bg-accent-soft font-semibold">
          Soltá las imágenes para agregarlas al diseño
        </div>
      )}
    </main>
  );
}
