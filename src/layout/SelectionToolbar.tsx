import { Fragment, useEffect, useLayoutEffect, useReducer, useRef, useState, type RefObject } from 'react';
import { editor } from '@/core/editor';
import { useUI } from '@/core/store';
import { Icon } from '@/ui/icons';
import { toolbarPosition } from './toolbarPosition';
import { useSelectionActions } from './useSelectionActions';

/**
 * Barra que aparece arriba de lo seleccionado en escritorio (como en Canva): editar texto, copiar, pegar,
 * duplicar, girar, subir o bajar capa y eliminar. En el celular está PhoneBar, fija abajo.
 */
export function SelectionToolbar({
  rootRef,
  scrollRef,
}: {
  rootRef: RefObject<HTMLElement | null>;
  scrollRef: RefObject<HTMLElement | null>;
}) {
  useUI((s) => s.zoom);
  const dialog = useUI((s) => !!s.dialog);
  const busy = useUI((s) => !!s.busy);
  const { active, moving, actions } = useSelectionActions();
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const barRef = useRef<HTMLDivElement>(null);

  // Vuelve a ubicarse al desplazar el lienzo o cambiar el tamaño de la ventana.
  useEffect(() => {
    const sc = scrollRef.current;
    let frame = 0;
    const place = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refresh);
    };
    sc?.addEventListener('scroll', place, { passive: true });
    addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(frame);
      sc?.removeEventListener('scroll', place);
      removeEventListener('resize', place);
    };
  }, [scrollRef]);

  // La posición depende del tamaño de la barra y de dónde está el lienzo: se calcula después de dibujar.
  // Corre en cada dibujo a propósito (lo que cambia está en Fabric, no en React); solo actualiza si se movió.
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- ver comentario de arriba
  useLayoutEffect(() => {
    const el = barRef.current;
    const root = rootRef.current?.getBoundingClientRect();
    const a = editor.mounted ? editor.getActive() : null;
    if (!el || !root || !a) return;
    const paper = editor.canvas.upperCanvasEl.getBoundingClientRect();
    const r = a.getBoundingRect();
    const z = editor.zoom;
    const p = toolbarPosition(
      {
        left: paper.left - root.left + r.left * z,
        top: paper.top - root.top + r.top * z,
        width: r.width * z,
        height: r.height * z,
      },
      { w: root.width, h: root.height },
      { w: el.offsetWidth, h: el.offsetHeight },
    );
    if (!pos || Math.abs(pos.left - p.left) > 0.5 || Math.abs(pos.top - p.top) > 0.5)
      setPos({ left: p.left, top: p.top });
  });

  // Se esconde mientras se mueve, escala o gira el objeto.
  if (!active || moving || dialog || busy) return null;
  return (
    <div
      ref={barRef}
      role="toolbar"
      aria-label="Acciones de la selección"
      data-testid="selection-toolbar"
      className="absolute z-10 flex max-w-[calc(100%-16px)] animate-pop items-center gap-0.5 overflow-x-auto rounded-xl border border-line bg-panel p-1 shadow-[0_8px_28px_rgba(0,0,0,.5)] [scrollbar-width:none]"
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
    >
      {actions.map((a) => (
        <Fragment key={a.id}>
          {a.danger && <span className="mx-0.5 h-6 w-px flex-none bg-line" />}
          <button
            type="button"
            title={a.label}
            aria-label={a.label}
            // Que el toque no le saque el foco al lienzo ni cierre el texto en edición antes de tiempo.
            onPointerDown={(e) => e.preventDefault()}
            onClick={a.onClick}
            className={`inline-grid size-10 flex-none place-items-center rounded-lg hover:bg-panel2 active:bg-panel2 pointer-coarse:size-11 ${a.danger ? 'text-err' : ''}`}
          >
            <Icon name={a.icon} />
          </button>
        </Fragment>
      ))}
    </div>
  );
}
