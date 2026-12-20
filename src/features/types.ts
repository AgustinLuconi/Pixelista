import type { ComponentType } from 'react';
import type { IconName } from '@/ui/icons';

/** Definición de una herramienta. Cada carpeta de src/features exporta una como `tool`. */
export interface ToolDefinition {
  id: string;
  /** Texto corto de la barra de herramientas. */
  label: string;
  icon: IconName;
  /** Orden en la barra (menor = más arriba). */
  order: number;
  /** Título del panel (por defecto, label). */
  title?: string;
  /** Contenido del panel lateral. Se monta al abrir la herramienta y se desmonta al cambiar. */
  Panel: ComponentType;
}
