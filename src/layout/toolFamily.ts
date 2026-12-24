// Familias de herramientas (lógica pura): cada una lleva un color del logo. Los colores están en styles/index.css.

export type ToolFamily = 'create' | 'photo' | 'assemble' | 'layers';

const FAMILIES: Record<string, ToolFamily> = {
  templates: 'create',
  text: 'create',
  uploads: 'create',
  elements: 'create',
  filters: 'photo',
  'bg-remove': 'photo',
  eraser: 'photo',
  stickers: 'assemble',
  collage: 'assemble',
  layers: 'layers',
};

export const familyOf = (tool: string | null): ToolFamily => FAMILIES[tool ?? ''] ?? 'create';

/** Verdadero si acá empieza otra familia: en la barra se deja un espacio. */
export const startsFamily = (tools: readonly string[], i: number): boolean =>
  i > 0 && familyOf(tools[i]!) !== familyOf(tools[i - 1]!);
