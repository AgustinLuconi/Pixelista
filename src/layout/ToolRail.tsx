import { uiActions, useUI } from '@/core/store';
import { TOOLS } from '@/features/registry';
import { Icon } from '@/ui/icons';

export function ToolRail() {
  const active = useUI((s) => s.activeTool);
  const panelOpen = useUI((s) => s.panelOpen);
  return (
    <nav
      aria-label="Herramientas"
      className="flex flex-col gap-1 overflow-y-auto border-r border-line bg-rail px-2 py-2.5 [grid-area:rail] max-md:flex-row max-md:overflow-x-auto max-md:overflow-y-hidden max-md:[scrollbar-width:none] max-md:border-t max-md:border-r-0 max-md:p-1.5"
    >
      {TOOLS.map((t) => (
        <button
          key={t.id}
          type="button"
          data-tool={t.id}
          title={t.title ?? t.label}
          aria-pressed={active === t.id}
          onClick={() => {
            if (active === t.id && panelOpen && window.innerWidth <= 768) uiActions.setPanelOpen(false);
            else uiActions.openTool(t.id);
          }}
          className="flex flex-none flex-col items-center gap-1 rounded-[10px] px-0.5 py-2 text-[11px] font-semibold text-muted hover:bg-panel2 hover:text-ink aria-pressed:bg-accent-soft aria-pressed:text-accent max-md:min-w-[68px] max-md:py-1.5 max-md:leading-tight"
        >
          <Icon name={t.icon} className="size-6" />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
