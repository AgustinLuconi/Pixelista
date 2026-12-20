import type { ToolDefinition } from '../types';
import { followDesignSize } from './fabricShapes';
import { Panel } from './Panel';

// El degradado de fondo sigue al tamaño del diseño aunque el panel esté cerrado.
followDesignSize();

export const tool: ToolDefinition = {
  id: 'elements',
  label: 'Formas',
  icon: 'shapes',
  order: 30,
  title: 'Formas y fondo',
  Panel,
};
