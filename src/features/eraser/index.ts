import type { ToolDefinition } from '../types';
import { Panel } from './Panel';

export const tool: ToolDefinition = {
  id: 'eraser',
  label: 'Borrador',
  icon: 'eraser',
  order: 60,
  title: 'Borrador mágico',
  Panel,
};
