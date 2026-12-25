// Abre los diálogos de la barra superior (también desde atajos de teclado).
import { uiActions } from '@/core/store';
import { ExportDialog } from './ExportDialog';
import { HelpDialog } from './HelpDialog';
import { NewDesignDialog } from './NewDesignDialog';

export const openExport = () => void uiActions.dialog('Exportar', <ExportDialog />, [], true);
export const openNewDesign = () => void uiActions.dialog('Nuevo diseño', <NewDesignDialog />);
export const openHelp = () => void uiActions.dialog('Atajos de teclado', <HelpDialog />);
