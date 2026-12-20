// Punto único para elegir la implementación de los servicios.
// Hoy: 'local' (todo en el navegador). Para sumar un backend, crear src/services/<backend>/ con las
// mismas interfaces (ProjectStore, AssetStore, AIService) y devolverlas acá según VITE_BACKEND.
import { BrowserAIService } from './local/ai';
import { InlineAssetStore } from './local/assets';
import { IndexedDBProjectStore } from './local/projects';
import type { Services } from './types';

function createLocalServices(): Services {
  return {
    backend: 'local',
    projects: new IndexedDBProjectStore(),
    assets: new InlineAssetStore(),
    ai: new BrowserAIService(),
  };
}

export const services: Services = createLocalServices();

/** Proyecto que se autoguarda mientras no haya un selector de proyectos. */
export const CURRENT_PROJECT = 'current';

export type * from './types';
