// IA en el navegador: quitar fondo (U²-Net en un Web Worker) y borrador (PatchMatch en un Web Worker).
import { inpaint } from '@/lib/ai/inpaint';
import { getMask, isModelReady, removeBackground } from '@/lib/ai/segment';
import type { AIService } from '../types';

export class BrowserAIService implements AIService {
  getMask = getMask;
  removeBackground = removeBackground;
  inpaint = inpaint;
  isSegmentationReady = isModelReady;
}
