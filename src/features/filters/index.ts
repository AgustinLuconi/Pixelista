import type { ToolDefinition } from '../types';
import { Panel } from './Panel';

export const tool: ToolDefinition = {
  id: 'filters',
  label: 'Ajustes',
  icon: 'filters',
  order: 40,
  title: 'Ajustes y filtros',
  Panel,
};
