import { useUI } from '@/core/store';
import { Icon } from '@/ui/icons';
import { useSelectionActions } from './useSelectionActions';

/**
 * Acciones de lo seleccionado en escritorio: editar texto, copiar, pegar, duplicar, girar, subir o bajar capa y
 * eliminar. Va en una franja fija arriba del lienzo, así nunca tapa el diseño. En el celular está PhoneBar.
 */
export function SelectionToolbar() {
  const dialog = useUI((s) => !!s.dialog);
  const busy = useUI((s) => !!s.busy);
  const { active, actions } = useSelectionActions();
  if (!active || dialog || busy) return null;
  return (
    <div
      role="toolbar"
      aria-label="Acciones de la selección"
      data-testid="selection-toolbar"
      className="flex max-w-full animate-pop items-center gap-0.5 overflow-x-auto rounded-2xl bg-panel2 p-1 [scrollbar-width:none]"
    >
      {actions.map((a) => (
        <button
          key={a.id}
          type="button"
          title={a.label}
          aria-label={a.label}
          // Que el toque no le saque el foco al lienzo ni cierre el texto en edición antes de tiempo.
          onPointerDown={(e) => e.preventDefault()}
          onClick={a.onClick}
          className={`flex min-h-12 min-w-11 flex-none flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] leading-tight font-semibold whitespace-nowrap hover:bg-panel3 active:bg-panel3 ${a.danger ? 'text-err' : ''}`}
        >
          <Icon name={a.icon} />
          <span className="max-xl:hidden">{a.short}</span>
        </button>
      ))}
    </div>
  );
}
