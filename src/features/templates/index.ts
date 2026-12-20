import { ensureFrameHooks } from '@/lib/photofit';
import type { ToolDefinition } from '../types';
import { Panel } from './Panel';

// Los marcos funcionan con cualquier herramienta abierta (doble clic, encuadre, texto de ayuda).
ensureFrameHooks();

export const tool: ToolDefinition = {
  id: 'templates',
  label: 'Diseños',
  icon: 'templates',
  order: 10,
  title: 'Diseños y portadas',
  Panel,
};
