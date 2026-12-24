import { useEffect, useRef, useState } from 'react';
import { editor } from '@/core/editor';
import { uiActions, useUI } from '@/core/store';
import type { PxObject } from '@/core/types';
import { Icon } from '@/ui/icons';
import { SaveStatus } from './SaveStatus';
import { panelForSelection } from './toolFor';
import { selectedTool, useSelectionActions, type SelectionAction } from './useSelectionActions';

const btn =
  'flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[11px] font-semibold whitespace-nowrap active:bg-panel2 aria-expanded:bg-accent-soft';

/**
 * Barra fija del celular, entre el panel y las pestañas: así nunca tapa el diseño.
 * Con algo elegido muestra sus acciones; si no, el tamaño del diseño y si está guardado.
 * Siempre ocupa el mismo lugar, para que el lienzo no salte al tocar un objeto.
 */
export function PhoneBar() {
  const width = useUI((s) => s.width);
  const height = useUI((s) => s.height);
  const { active, actions } = useSelectionActions();
  // "Más" se cierra solo al elegir otro objeto: queda atado al objeto con el que se abrió.
  const [menuFor, setMenuFor] = useState<PxObject | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuOpen = !!active && menuFor === active;

  // Con el panel abierto, tocar un objeto muestra sus opciones (texto → Texto, foto → Ajustes…).
  const mounted = editor.mounted;
  useEffect(() => {
    if (!mounted) return;
    const c = editor.canvas;
    const onUp = (e: { isClick?: boolean }) => {
      const s = useUI.getState();
      if (!e.isClick || c.isDrawingMode || !s.panelOpen) return;
      if ((editor.getActive() as { isEditing?: boolean } | null)?.isEditing) return;
      const next = panelForSelection(s.activeTool, selectedTool());
      if (next) uiActions.openTool(next);
    };
    c.on('mouse:up', onUp);
    return () => {
      c.off('mouse:up', onUp);
    };
  }, [mounted]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: Event) => {
      if (!rootRef.current?.contains(e.target as Node)) setMenuFor(null);
    };
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, [menuOpen]);

  if (!active)
    return (
      <div className="flex items-center justify-center gap-3 border-t border-line bg-panel px-4 [grid-area:actions]">
        <span data-testid="size-badge" className="text-xs text-muted tabular-nums">
          {width} × {height} px
        </span>
        <SaveStatus />
      </div>
    );

  const main = actions.filter((a) => !a.secondary);
  const more = actions.filter((a) => a.secondary);
  const item = (a: SelectionAction, text: string, className: string) => (
    <button
      key={a.id}
      type="button"
      aria-label={a.label}
      // Que el toque no le saque el foco al lienzo ni cierre el texto en edición antes de tiempo.
      onPointerDown={(e) => e.preventDefault()}
      onClick={a.onClick}
      className={`${className} ${a.danger ? 'text-err' : ''}`}
    >
      <Icon name={a.icon} />
      <span>{text}</span>
    </button>
  );
  return (
    <div
      ref={rootRef}
      role="toolbar"
      aria-label="Acciones de la selección"
      data-testid="selection-toolbar"
      className="relative z-10 flex items-center gap-1 border-t border-line bg-panel px-1.5 [grid-area:actions]"
    >
      {main.map((a) => item(a, a.short, btn))}
      {more.length > 0 && (
        <button
          type="button"
          aria-label="Más acciones"
          aria-expanded={menuOpen}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => setMenuFor(menuOpen ? null : active)}
          className={btn}
        >
          <Icon name="more" />
          <span>Más</span>
        </button>
      )}
      {menuOpen && (
        <div className="absolute right-2 bottom-full mb-2 grid min-w-52 animate-pop rounded-xl border border-line bg-panel p-1 shadow-[0_8px_28px_rgba(0,0,0,.5)]">
          {more.map((a) =>
            item(
              a,
              a.label,
              'flex min-h-11 items-center gap-3 rounded-lg px-3 text-left font-medium active:bg-panel2',
            ),
          )}
        </div>
      )}
    </div>
  );
}
