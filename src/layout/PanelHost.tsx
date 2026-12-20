import { Component, type ReactNode } from 'react';
import { uiActions, useUI } from '@/core/store';
import { TOOLS } from '@/features/registry';
import { Empty, IconButton } from '@/ui/kit';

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

export function PanelHost() {
  const active = useUI((s) => s.activeTool);
  const open = useUI((s) => s.panelOpen);
  const tool = TOOLS.find((t) => t.id === active);
  return (
    <aside
      aria-live="polite"
      data-panel={active ?? ''}
      className={`flex flex-col overflow-hidden border-l border-line bg-panel [grid-area:panel] max-md:max-h-[46dvh] max-md:border-t max-md:border-l-0 ${open ? '' : 'max-md:hidden'}`}
    >
      <div className="flex items-center justify-between pt-3.5 pr-3 pb-2 pl-4">
        <h2 className="m-0 font-display text-[17px] font-bold">
          {tool ? (tool.title ?? tool.label) : 'Pixelista'}
        </h2>
        <IconButton
          icon="close"
          label="Cerrar panel"
          className="md:hidden"
          onClick={() => uiActions.setPanelOpen(false)}
        />
      </div>
      <div key={active ?? 'none'} className="flex-1 overflow-y-auto px-4 pt-1 pb-6">
        {tool && (
          <ToolBoundary key={tool.id}>
            <tool.Panel />
          </ToolBoundary>
        )}
      </div>
    </aside>
  );
}
