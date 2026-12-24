import { useState } from 'react';
import { editor } from '@/core/editor';
import { SIZE_PRESETS } from '@/core/presets';
import { uiActions } from '@/core/store';
import { clamp } from '@/core/util';
import { Button, Chips, DialogFooter, Field, Hint, Stack } from '@/ui/kit';

const inputCls = 'min-h-[42px] rounded-lg border border-transparent bg-panel2 px-2.5 text-base';

export function NewDesignDialog() {
  const first = SIZE_PRESETS[0];
  const [w, setW] = useState(first?.w ?? 1080);
  const [h, setH] = useState(first?.h ?? 1080);
  const [bg, setBg] = useState('#ffffff');
  const create = () => {
    editor.newDesign(clamp(w || 1080, 16, 8000), clamp(h || 1080, 16, 8000), bg || null, {
      keepHistory: true,
    });
    uiActions.closeDialog();
    uiActions.setHomeOpen(false);
  };
  return (
    <Stack>
      <div className="grid grid-cols-2 gap-2">
        {SIZE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.w === w && p.h === h}
            onClick={() => {
              setW(p.w);
              setH(p.h);
            }}
            className="flex flex-col items-start gap-0.5 rounded-lg border border-transparent bg-panel2 px-3 py-2.5 text-left aria-pressed:bg-accent aria-pressed:text-on-accent"
          >
            <b className="font-semibold">{p.name}</b>
            <small className="text-muted tabular-nums">
              {p.w} × {p.h} px
            </small>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Ancho (px)">
          <input
            className={inputCls}
            type="number"
            min={16}
            max={8000}
            value={w}
            onChange={(e) => setW(Number(e.target.value))}
          />
        </Field>
        <Field label="Alto (px)">
          <input
            className={inputCls}
            type="number"
            min={16}
            max={8000}
            value={h}
            onChange={(e) => setH(Number(e.target.value))}
          />
        </Field>
      </div>
      <Field label="Fondo">
        <Chips
          options={[
            ['#ffffff', 'Blanco'],
            ['', 'Transparente'],
            ['#111111', 'Negro'],
          ]}
          value={bg}
          onChange={setBg}
        />
      </Field>
      <Hint>El diseño actual se reemplaza. Si te arrepentís, podés deshacer.</Hint>
      <DialogFooter>
        <Button onClick={() => uiActions.closeDialog()}>Cancelar</Button>
        <Button primary onClick={create}>
          Crear
        </Button>
      </DialogFooter>
    </Stack>
  );
}
