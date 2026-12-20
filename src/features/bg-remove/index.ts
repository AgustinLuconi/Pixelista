import type { ToolDefinition } from '../types';
import { Panel } from './Panel';

export const tool: ToolDefinition = {
  id: 'bg-remove',
  label: 'Quitar fondo',
  icon: 'cutout',
  order: 50,
  Panel,
};
