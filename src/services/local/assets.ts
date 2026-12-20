// Imágenes locales: quedan dentro del diseño como dataURL (achicadas a 4096 px como máximo).
import { fileToDataURL } from '@/core/util';
import type { AssetStore } from '../types';

export class InlineAssetStore implements AssetStore {
  put(file: Blob): Promise<string> {
    return fileToDataURL(file);
  }
}
