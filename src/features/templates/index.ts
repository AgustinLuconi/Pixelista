import type { ToolDefinition } from '../types';
import { Panel } from './Panel';

export const tool: ToolDefinition = {
  id: 'templates',
  label: 'Diseños',
  icon: 'templates',
  order: 10,
  title: 'Diseños y portadas',
  Panel,
};
