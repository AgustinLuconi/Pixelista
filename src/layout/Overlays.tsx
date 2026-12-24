import { useEffect, useRef } from 'react';
import { uiActions, useUI } from '@/core/store';
import { Button, IconButton } from '@/ui/kit';

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  return (
    <div
      role="status"
      className="pointer-events-none fixed bottom-6 left-1/2 z-50 grid w-max max-w-[calc(100vw-24px)] -translate-x-1/2 gap-2 max-md:bottom-[136px]"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`animate-pop rounded-xl px-4.5 py-3 font-semibold shadow-[0_6px_24px_rgba(0,0,0,.4)] ${t.kind === 'err' ? 'bg-err text-[#2b060d]' : t.kind === 'ok' ? 'bg-ok text-[#05231a]' : 'bg-ink text-bg'}`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function BusyOverlay() {
  const busy = useUI((s) => s.busy);
  if (!busy) return null;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-[rgba(10,10,12,.6)]" data-busy>
      <div className="min-w-[260px] rounded-2xl bg-panel px-5.5 py-5 text-center">
        <div className="mx-auto size-7 animate-spin rounded-full border-[3px] border-panel2 border-t-accent" />
        <p className="my-3">{busy.label}</p>
        <div className="h-1.5 overflow-hidden rounded-full bg-panel2">
          <i
            className="block h-full bg-accent transition-[width]"
            style={{ width: `${Math.round((busy.progress ?? 0) * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function DialogHost() {
  const dialog = useUI((s) => s.dialog);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (dialog && !d.open) d.showModal();
    if (!dialog && d.open) d.close();
  }, [dialog]);
  return (
    <dialog
      ref={ref}
      onClose={() => uiActions.closeDialog()}
      className={`m-auto max-h-[calc(100dvh-40px)] ${dialog?.wide ? 'w-[min(860px,calc(100vw-24px))]' : 'w-[min(560px,calc(100vw-24px))]'} rounded-3xl border-0 bg-panel p-0 text-ink backdrop:bg-[rgb(13_10_16/0.78)]`}
    >
      {dialog && (
        <>
          <div className="flex items-center justify-between px-4.5 pt-4 pb-1.5">
            <h2 className="m-0 font-display text-2xl font-bold tracking-tight">{dialog.title}</h2>
            <IconButton icon="close" label="Cerrar" onClick={() => uiActions.closeDialog()} />
          </div>
          <div className="overflow-auto px-4.5 pt-2 pb-4.5">{dialog.body}</div>
          {dialog.actions.length > 0 && (
            <div className="flex justify-end gap-2 border-t border-line px-4.5 pt-3 pb-4">
              {dialog.actions.map((a) => (
                <Button
                  key={a.label}
                  primary={a.primary}
                  onClick={() => void a.onClick(() => uiActions.closeDialog())}
                >
                  {a.label}
                </Button>
              ))}
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
