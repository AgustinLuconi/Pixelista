import { Component, useRef, useState, type ReactNode } from 'react';
import { uiActions, useUI } from '@/core/store';
import { TOOLS } from '@/features/registry';
import { Empty, IconButton } from '@/ui/kit';
import { PANEL_DEFAULT, PANEL_MAX, snapPanel, stepPanel } from './panelSize';
import { usePhone } from './phone';
import { familyOf } from './toolFamily';
import { groupOf } from './toolGroups';

/** Si una herramienta falla, se muestra un aviso en su panel y el resto de la app sigue andando. */
class ToolBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.error(error);
  }
  override render() {
    return this.state.failed ? <Empty>Esta herramienta no se pudo cargar.</Empty> : this.props.children;
  }
}

/** Manija del panel en el celular: se arrastra para agrandarlo, achicarlo o cerrarlo. */
function PanelHandle({
  size,
  onSize,
  onDrag,
}: {
  size: number;
  onSize: (size: number) => void;
  /** Alto en píxeles mientras se arrastra; null al terminar. */
  onDrag: (px: number | null) => void;
}) {
  const start = useRef<{ y: number; h: number } | null>(null);
  const dragged = useRef(false);
  const heightAt = (y: number) => {
    const s = start.current;
    return s ? Math.min(innerHeight * PANEL_MAX, Math.max(0, s.h + s.y - y)) : 0;
  };
  return (
    <button
      type="button"
      aria-label="Cambiar el alto del panel"
      title="Arrastrá para agrandar o achicar"
      className="grid h-6 w-full flex-none touch-none cursor-ns-resize place-items-center"
      onPointerDown={(e) => {
        const panel = e.currentTarget.closest('aside');
        if (!panel) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { y: e.clientY, h: panel.offsetHeight };
        dragged.current = false;
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        if (Math.abs(e.clientY - start.current.y) > 4) dragged.current = true;
        if (dragged.current) onDrag(heightAt(e.clientY));
      }}
      onPointerUp={(e) => {
        if (start.current && dragged.current) {
          const next = snapPanel(heightAt(e.clientY), innerHeight);
          if (next === null) uiActions.setPanelOpen(false);
          else onSize(next);
        }
        start.current = null;
        onDrag(null);
      }}
      onPointerCancel={() => {
        start.current = null;
        onDrag(null);
      }}
      onClick={() => {
        // El clic que llega después de arrastrar no cuenta.
        if (dragged.current) dragged.current = false;
        else onSize(size === PANEL_MAX ? PANEL_DEFAULT : PANEL_MAX);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        onSize(stepPanel(size, e.key === 'ArrowUp' ? 1 : -1));
      }}
    >
      <span className="h-[5px] w-10 rounded-full bg-dim" />
    </button>
  );
}

export function PanelHost() {
  const active = useUI((s) => s.activeTool);
  const open = useUI((s) => s.panelOpen);
  const homeOpen = useUI((s) => s.homeOpen);
  const phone = usePhone();
  const [size, setSize] = useState(PANEL_DEFAULT);
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const tool = TOOLS.find((t) => t.id === active);
  const group = phone ? groupOf(active) : undefined;
  const tabs = group?.tools ?? [];
  const hasTabs = tabs.length > 1;
  // En el celular el alto es siempre el mismo, para que el lienzo no salte al cambiar de herramienta.
  const height = phone ? (dragHeight ?? `${size * 100}dvh`) : undefined;
  return (
    <aside
      aria-live="polite"
      data-panel={active ?? ''}
      data-family={group?.family ?? familyOf(active)}
      inert={homeOpen}
      style={{ height }}
      className={`flex flex-col overflow-hidden [grid-area:panel] max-md:rounded-t-3xl max-md:bg-panel ${open ? '' : 'max-md:hidden'}`}
    >
      {phone && <PanelHandle size={size} onSize={setSize} onDrag={setDragHeight} />}
      <div className="flex flex-none items-center justify-between gap-2 pt-3 pr-3 pb-3 pl-5 max-md:pb-2 max-md:pl-4 max-md:pt-0">
        <h2
          className={
            hasTabs ? 'sr-only' : 'm-0 font-display text-2xl font-bold tracking-tight max-md:text-xl'
          }
        >
          {tool ? (tool.title ?? tool.label) : 'Pixelista'}
        </h2>
        {hasTabs && (
          <div
            role="tablist"
            aria-label="Herramientas de esta pestaña"
            className="-ml-2 flex flex-1 gap-1 overflow-x-auto [scrollbar-width:none]"
          >
            {tabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                data-subtool={id}
                aria-selected={id === active}
                onClick={() => uiActions.openTool(id)}
                className="min-h-11 flex-none rounded-lg px-2.5 text-[13px] font-semibold text-muted aria-selected:bg-accent aria-selected:text-on-accent"
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <IconButton
          icon="close"
          label="Cerrar panel"
          className="md:hidden"
          onClick={() => uiActions.setPanelOpen(false)}
        />
      </div>
      <div key={active ?? 'none'} className="flex-1 overflow-y-auto px-5 pt-1 pb-6 max-md:px-4">
        {tool && (
          <ToolBoundary key={tool.id}>
            <tool.Panel />
          </ToolBoundary>
        )}
      </div>
    </aside>
  );
}
