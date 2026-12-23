// En el celular las herramientas se agrupan en cinco pestañas (lógica pura). En escritorio se ven todas.
import type { IconName } from '@/ui/icons';

export interface ToolGroup {
  id: string;
  label: string;
  icon: IconName;
  /** Herramientas del grupo con el nombre que llevan adentro. La primera se abre por defecto. */
  tools: readonly (readonly [id: string, label: string])[];
}

export const TOOL_GROUPS: readonly ToolGroup[] = [
  {
    id: 'designs',
    label: 'Diseños',
    icon: 'templates',
    tools: [
      ['templates', 'Plantillas'],
      ['collage', 'Collage'],
    ],
  },
  { id: 'text', label: 'Texto', icon: 'text', tools: [['text', 'Texto']] },
  {
    id: 'photos',
    label: 'Fotos',
    icon: 'image',
    tools: [
      ['uploads', 'Subir'],
      ['filters', 'Retocar'],
      ['bg-remove', 'Quitar fondo'],
      ['eraser', 'Borrador'],
    ],
  },
  {
    id: 'elements',
    label: 'Elementos',
    icon: 'shapes',
    tools: [
      ['elements', 'Formas'],
      ['stickers', 'Stickers'],
    ],
  },
  { id: 'layers', label: 'Capas', icon: 'layers', tools: [['layers', 'Capas']] },
];

export const groupOf = (tool: string | null): ToolGroup | undefined =>
  TOOL_GROUPS.find((g) => g.tools.some(([id]) => id === tool));

/** Qué se abre al tocar una pestaña: lo que sirve para lo seleccionado, o la primera herramienta. */
export function toolToOpen(group: ToolGroup, selectedTool: string | null): string {
  if (selectedTool && group.tools.some(([id]) => id === selectedTool)) return selectedTool;
  return group.tools[0]![0];
}
