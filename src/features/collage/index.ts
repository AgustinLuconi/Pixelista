import { ensureFrameHooks, registerFrameExtra } from '@/lib/photofit';
import type { ToolDefinition } from '../types';
import { Panel } from './Panel';

// Las fotos de las celdas recuerdan su número de celda (para reacomodarlas en orden).
registerFrameExtra('collage-cell', (cell) => ({ index: (cell.erData?.index as number | undefined) ?? 0 }));
ensureFrameHooks();

export const tool: ToolDefinition = { id: 'collage', label: 'Collage', icon: 'collage', order: 80, Panel };
