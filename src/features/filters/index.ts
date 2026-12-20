import type { ToolDefinition } from '../types';
import { watchOversize } from './engine';
import { Panel } from './Panel';

// Al cargar o deshacer, las imágenes muy grandes se vuelven a filtrar en 2D (aunque el panel esté cerrado).
watchOversize();

export const tool: ToolDefinition = {
  id: 'filters',
  label: 'Ajustes',
  icon: 'filters',
  order: 40,
  title: 'Ajustes y filtros',
  Panel,
};
