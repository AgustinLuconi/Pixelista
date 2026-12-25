import { useCallback } from 'react';
import { editor } from '@/core/editor';
import { CURRENT_PROJECT, services } from '@/services';
import { uiActions, useUI } from '@/core/store';
import { debounce } from '@/core/util';
import { TOOLS } from '@/features/registry';
import { BusyOverlay, DialogHost, Toasts } from '@/layout/Overlays';
import { Home } from '@/layout/Home';
import { PanelHost } from '@/layout/PanelHost';
import { isPhone, usePhone } from '@/layout/phone';
import { PhoneBar } from '@/layout/PhoneBar';
import { Stage } from '@/layout/Stage';
import { ToolRail } from '@/layout/ToolRail';
import { TopBar } from '@/layout/TopBar';
import { useBackButton } from '@/layout/useBackButton';
import { useShortcuts } from '@/layout/useShortcuts';

let started = false;
let saveWarned = false;

/** Arranque: recupera el último diseño guardado y activa el autoguardado. */
async function start(): Promise<void> {
  if (started) return;
  started = true;
  const saved = await services.projects.load(CURRENT_PROJECT);
  if (saved?.width) {
    try {
      await editor.load(saved);
    } catch (e) {
      console.error(e);
      editor.newDesign(1080, 1080);
    }
  } else editor.newDesign(1080, 1080);
  if (saved?.width) useUI.setState({ saveState: 'saved' });
  let saveSeq = 0;
  const autosave = debounce(() => {
    const seq = ++saveSeq;
    // Si hubo otro cambio mientras se guardaba, el estado lo pone el guardado siguiente.
    const finish = (saveState: 'saved' | 'error') => {
      if (seq === saveSeq) useUI.setState({ saveState });
    };
    services.projects.save(CURRENT_PROJECT, editor.serialize()).then(
      () => finish('saved'),
      (e: unknown) => {
        console.error(e);
        finish('error');
        // Pasa sobre todo cuando el navegador se queda sin espacio (fotos muy grandes).
        if (!saveWarned)
          editor.toast('No se pudo guardar el diseño en este navegador. Exportalo para no perderlo.', 'err');
        saveWarned = true;
      },
    );
  }, 1200);
  editor.on('change', () => {
    saveSeq++;
    useUI.setState({ saveState: 'saving' });
    autosave();
  });
  // Si se cierra la pestaña o se pasa a otra app justo después de un cambio, se guarda igual.
  addEventListener('pagehide', autosave.flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') autosave.flush();
  });
  const first = TOOLS[0];
  if (first) uiActions.openTool(first.id);
  if (isPhone()) uiActions.setPanelOpen(false);
  // Sin nada dibujado, se arranca en la portada.
  if (!editor.canvas.getObjects().length) uiActions.setHomeOpen(true);
}

export function App() {
  useShortcuts();
  useBackButton();
  const phone = usePhone();
  const onReady = useCallback(() => void start(), []);
  return (
    <div className="grid h-dvh grid-cols-[100px_minmax(0,1fr)_344px] grid-rows-[68px_minmax(0,1fr)] [grid-template-areas:'top_top_top'_'rail_stage_panel'] max-lg:grid-cols-[88px_minmax(0,1fr)_300px] max-md:grid-cols-[minmax(0,1fr)] max-md:grid-rows-[60px_minmax(0,1fr)_auto_56px_68px] max-md:[grid-template-areas:'top'_'stage'_'panel'_'actions'_'rail']">
      <TopBar />
      <ToolRail />
      <Stage onReady={onReady} />
      <PanelHost />
      {phone && <PhoneBar />}
      <Home />
      <Toasts />
      <BusyOverlay />
      <DialogHost />
    </div>
  );
}
