import { uiActions } from '@/core/store';
import { Button, DialogFooter } from '@/ui/kit';
import { SHORTCUT_HELP } from '../shortcuts';

export function HelpDialog() {
  return (
    <>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        {SHORTCUT_HELP.map(([keys, what]) => (
          <div key={what} className="contents">
            <dt>
              <kbd className="rounded-md border border-transparent bg-panel2 px-1.5 py-0.5 font-sans text-[12.5px] whitespace-nowrap">
                {keys}
              </kbd>
            </dt>
            <dd className="m-0 text-muted">{what}</dd>
          </div>
        ))}
      </dl>
      <DialogFooter>
        <Button primary onClick={() => uiActions.closeDialog()}>
          Entendido
        </Button>
      </DialogFooter>
    </>
  );
}
