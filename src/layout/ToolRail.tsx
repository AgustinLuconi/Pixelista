import { uiActions, useUI } from '@/core/store';
import { TOOLS } from '@/features/registry';
import { cx } from '@/ui/cx';
import { Icon, type IconName } from '@/ui/icons';
import { usePhone } from './phone';
import { familyOf, startsFamily, type ToolFamily } from './toolFamily';
import { groupOf, TOOL_GROUPS, toolToOpen } from './toolGroups';
import { selectedTool } from './useSelectionActions';

const TOOL_IDS = TOOLS.map((t) => t.id);

function RailButton({
  icon,
  label,
  title,
  pressed,
  family,
  gap,
  onClick,
  ...data
}: {
  icon: IconName;
  label: string;
  title?: string;
  pressed: boolean;
  family: ToolFamily;
  /** Deja aire arriba: empieza otra familia. */
  gap?: boolean;
  onClick: () => void;
  'data-tool'?: string;
  'data-group'?: string;
}) {
  return (
    <button
      type="button"
      {...data}
      data-family={family}
      title={title}
      aria-pressed={pressed}
      onClick={onClick}
      className={cx(
        'group flex min-h-[58px] flex-none flex-col items-center justify-center gap-1 rounded-2xl px-1.5 py-1.5 max-md:px-0.5 text-xs leading-tight font-semibold hover:bg-panel2 aria-pressed:bg-accent aria-pressed:text-on-accent max-md:min-h-0 max-md:flex-1',
        gap && 'mt-3',
      )}
    >
      <Icon name={icon} className="size-6 text-accent group-aria-pressed:text-on-accent" />
      <span>{label}</span>
    </button>
  );
}

/** Herramientas: todas al costado en escritorio; cinco pestañas abajo en el celular. */
export function ToolRail() {
  const active = useUI((s) => s.activeTool);
  const panelOpen = useUI((s) => s.panelOpen);
  const homeOpen = useUI((s) => s.homeOpen);
  const phone = usePhone();
  const group = groupOf(active);
  return (
    <nav
      aria-label="Herramientas"
      className="flex flex-col gap-1 overflow-y-auto px-2.5 pt-1 pb-3 [scrollbar-width:none] [grid-area:rail] max-md:flex-row max-md:overflow-hidden max-md:p-1.5"
    >
      {phone
        ? TOOL_GROUPS.map((g) => (
            <RailButton
              key={g.id}
              data-group={g.id}
              icon={g.icon}
              label={g.label}
              family={g.family}
              pressed={!homeOpen && panelOpen && g === group}
              onClick={() => {
                if (g === group && panelOpen && !homeOpen) uiActions.setPanelOpen(false);
                else uiActions.openTool(toolToOpen(g, selectedTool()));
              }}
            />
          ))
        : TOOLS.map((t, i) => (
            <RailButton
              key={t.id}
              data-tool={t.id}
              icon={t.icon}
              label={t.label}
              title={t.title ?? t.label}
              family={familyOf(t.id)}
              gap={startsFamily(TOOL_IDS, i)}
              pressed={!homeOpen && active === t.id}
              onClick={() => uiActions.openTool(t.id)}
            />
          ))}
    </nav>
  );
}
