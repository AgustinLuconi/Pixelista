// Lista de herramientas. Para sumar una: crear src/features/<id>/index.ts y agregarla acá.
import type { ToolDefinition } from './types';
import { tool as Templates } from './templates';
import { tool as Text } from './text';
import { tool as Uploads } from './uploads';
import { tool as Elements } from './elements';
import { tool as Filters } from './filters';
import { tool as BgRemove } from './bg-remove';
import { tool as Eraser } from './eraser';
import { tool as Stickers } from './stickers';
import { tool as Collage } from './collage';
import { tool as Layers } from './layers';

export const TOOLS: ToolDefinition[] = [
  Templates,
  Text,
  Uploads,
  Elements,
  Filters,
  BgRemove,
  Eraser,
  Stickers,
  Collage,
  Layers,
].sort((a, b) => a.order - b.order);
