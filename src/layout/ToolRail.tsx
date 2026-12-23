import { uiActions, useUI } from '@/core/store';
import { TOOLS } from '@/features/registry';
import { Icon, type IconName } from '@/ui/icons';
import { usePhone } from './phone';
import { groupOf, TOOL_GROUPS, toolToOpen } from './toolGroups';
import { selectedTool } from './useSelectionActions';

function RailButton({
  icon,
  label,
  title,
  pressed,
  onClick,
  ...data
}: {
  icon: IconName;
  label: string;
  title?: string;
  pressed: boolean;
  onClick: () => void;
  'data-tool'?: string;
  'data-group'?: string;
}) {
  return (
    <button
      type="button"
      {...data}
      title={title}
      aria-pressed={pressed}
      onClick={onClick}
      className="flex flex-none flex-col items-center justify-center gap-1 rounded-[10px] px-0.5 py-2 text-[11px] font-semibold text-muted hover:bg-panel2 hover:text-ink aria-pressed:bg-accent-soft aria-pressed:text-accent max-md:flex-1 max-md:py-1.5 max-md:text-xs max-md:leading-tight"
    >
      <Icon name={icon} className="size-6" />
      <span>{label}</span>
    </button>
  );
}

/** Herramientas: todas al costado en escritorio; cinco pestañas abajo en el celular. */
export function ToolRail() {
  const active = useUI((s) => s.activeTool);
  const panelOpen = useUI((s) => s.panelOpen);
  const phone = usePhone();
  const group = groupOf(active);
  return (
    <nav
      aria-label="Herramientas"
      className="flex flex-col gap-1 overflow-y-auto border-r border-line bg-rail px-2 py-2.5 [grid-area:rail] max-md:flex-row max-md:overflow-hidden max-md:border-t max-md:border-r-0 max-md:p-1.5"
    >
      {phone
        ? TOOL_GROUPS.map((g) => (
            <RailButton
              key={g.id}
              data-group={g.id}
              icon={g.icon}
              label={g.label}
              pressed={panelOpen && g === group}
              onClick={() => {
                if (g === group && panelOpen) uiActions.setPanelOpen(false);
                else uiActions.openTool(toolToOpen(g, selectedTool()));
              }}
            />
          ))
        : TOOLS.map((t) => (
            <RailButton
              key={t.id}
              data-tool={t.id}
              icon={t.icon}
              label={t.label}
              title={t.title ?? t.label}
              pressed={active === t.id}
              onClick={() => uiActions.openTool(t.id)}
            />
          ))}
    </nav>
  );
}
