import { editor } from '@/core/editor';
import { openImages } from '@/core/open-images';
import { uiActions, useUI } from '@/core/store';
import { Icon } from '@/ui/icons';
import { Button, IconButton } from '@/ui/kit';
import { ExportDialog } from './dialogs/ExportDialog';
import { NewDesignDialog } from './dialogs/NewDesignDialog';
import { InstallButton } from './InstallButton';

export function TopBar() {
  const { canUndo, canRedo, zoom } = useUI();
  return (
    <header className="flex items-center gap-3 border-b border-line bg-rail pr-3 pl-4 [grid-area:top] max-md:gap-1.5 max-md:px-2">
      <div className="flex items-center gap-2.5 font-display text-lg font-extrabold whitespace-nowrap">
        <img
          src={`${import.meta.env.BASE_URL}logo.svg`}
          alt=""
          width={28}
          height={28}
          className="block size-7"
        />
        <span className="max-md:hidden">Pixelista</span>
      </div>
      <div className="flex flex-1 items-center justify-center gap-1.5 overflow-x-auto [scrollbar-width:none] max-md:justify-start">
        <Button
          ghost
          onClick={() => uiActions.dialog('Nuevo diseño', <NewDesignDialog />)}
          title="Nuevo diseño"
        >
          Nuevo
        </Button>
        <label className="inline-flex min-h-[38px] cursor-pointer items-center rounded-[9px] px-3.5 font-semibold whitespace-nowrap hover:bg-panel2">
          Abrir imagen
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const f = [...(e.target.files ?? [])];
              e.target.value = '';
              void openImages(f);
            }}
          />
        </label>
        <span className="mx-1 h-6 w-px flex-none bg-line" />
        <IconButton
          icon="undo"
          label="Deshacer (Ctrl+Z)"
          disabled={!canUndo}
          onClick={() => void editor.undo()}
        />
        <IconButton
          icon="redo"
          label="Rehacer (Ctrl+Y)"
          disabled={!canRedo}
          onClick={() => void editor.redo()}
        />
        <span className="mx-1 h-6 w-px flex-none bg-line max-md:hidden" />
        <div className="flex items-center max-md:hidden">
          <IconButton
            icon="zoomOut"
            label="Alejar"
            onClick={() => {
              editor.autoFit = false;
              editor.setZoom(editor.zoom / 1.25);
            }}
          />
          <Button
            ghost
            className="min-w-16 tabular-nums"
            title="Ajustar a la pantalla"
            onClick={() => editor.fit()}
          >
            {Math.round(zoom * 100)}%
          </Button>
          <IconButton
            icon="zoomIn"
            label="Acercar"
            onClick={() => {
              editor.autoFit = false;
              editor.setZoom(editor.zoom * 1.25);
            }}
          />
        </div>
      </div>
      <InstallButton />
      <Button primary onClick={() => uiActions.dialog('Exportar', <ExportDialog />)}>
        <Icon name="download" className="size-5 md:hidden" />
        <span className="max-md:sr-only">Exportar</span>
      </Button>
    </header>
  );
}
