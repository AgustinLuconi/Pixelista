import type { ToolDefinition } from '../types';
import { Panel } from './Panel';

export const tool: ToolDefinition = {
  id: 'uploads',
  label: 'Imágenes',
  icon: 'image',
  order: 25,
  title: 'Tus imágenes',
  Panel,
};
