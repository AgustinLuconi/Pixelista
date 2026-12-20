import type { ToolDefinition } from '../types';
import { Panel } from './Panel';
import { installFontRefresh } from './textOps';

// Los textos se vuelven a medir cuando llegan las fuentes, aunque el panel esté cerrado.
installFontRefresh();

export const tool: ToolDefinition = { id: 'text', label: 'Texto', icon: 'text', order: 20, Panel };
