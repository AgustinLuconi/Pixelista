import type { ToolDefinition } from '../types';
import { Panel } from './Panel';

export const tool: ToolDefinition = {
  id: 'stickers',
  label: 'Stickers',
  icon: 'sticker',
  order: 70,
  title: 'Creador de stickers',
  Panel,
};
