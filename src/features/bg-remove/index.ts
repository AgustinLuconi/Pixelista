import type { ToolDefinition } from '../types';
import { watchFills } from './engine';
import { Panel } from './Panel';

// El fondo nuevo sigue a su foto (y se va con ella si se borra), aunque el panel esté cerrado.
watchFills();

export const tool: ToolDefinition = {
  id: 'bg-remove',
  label: 'Quitar fondo',
  icon: 'cutout',
  order: 50,
  Panel,
};
