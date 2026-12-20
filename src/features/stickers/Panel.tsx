// Herramienta "Stickers": convierte una foto en sticker (sujeto recortado + borde + sombra), le suma un texto
// tipo meme, lo exporta en PNG o WebP para WhatsApp y ofrece insignias vectoriales listas.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx } from '@/ui/cx';
import { editor } from '@/core/editor';
import { useEditorEvent } from '@/core/hooks';
import { debounce } from '@/core/util';
import { services } from '@/services';
import {
  Button,
  Chips,
  ColorField,
  FileButton,
  Grid,
  Hint,
  Section,
  Slider,
  Stack,
  TextField,
  Tile,
} from '@/ui/kit';
import { addBadge, addCaption, exportPNG, exportWhatsApp } from './actions';
import { BADGES, badgeThumbs } from './badges';
import { adopt, place, regenerate, setOpts, setSource, useSticker, type StickerOpts } from './store';

const CHECKER = 'repeating-conic-gradient(#2c2c33 0 25%,#232329 0 50%) 0 0/16px 16px';

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[13px]">
      <input
        type="checkbox"
        className="m-0 size-[18px] accent-accent"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}

function Preview({ canvas }: { canvas: HTMLCanvasElement | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    if (canvas) host.replaceChildren(canvas);
    else host.replaceChildren();
  }, [canvas]);
  return (
    <div
      data-testid="sticker-preview"
      className="grid min-h-[180px] place-items-center rounded-[10px] border border-line p-2.5"
      style={{ background: CHECKER }}
    >
      <div
        ref={ref}
        className={canvas ? '[&>canvas]:block [&>canvas]:max-h-[220px] [&>canvas]:max-w-full' : 'hidden'}
      />
      {!canvas && <p className="m-0 text-[12.5px] text-muted">Subí una foto y tu sticker aparece acá</p>}
    </div>
  );
}

function Badges() {
  const [thumbs, setThumbs] = useState<string[] | null>(null);
  useEffect(() => {
    let alive = true;
    void badgeThumbs().then((t) => alive && setThumbs(t));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <Grid cols={4} className="gap-1.5">
      {BADGES.map((b, i) => (
        <Tile key={b.name} title={`Agregar "${b.name}"`} onClick={() => void addBadge(i)}>
          {thumbs?.[i] ? (
            <img
              src={thumbs[i]}
              alt={`Agregar ${b.name}`}
              style={{
                objectFit: 'contain',
                padding: 6,
                background: CHECKER.replace('16px 16px', '12px 12px'),
              }}
            />
          ) : (
            <span>{b.name}</span>
          )}
        </Tile>
      ))}
    </Grid>
  );
}

export function Panel() {
  const { opts, label, preview, caption, font, lastExport } = useSticker();

  // Retocar un sticker ya colocado al volver a seleccionarlo.
  useEditorEvent(
    'selection',
    useCallback((t) => adopt(t as Parameters<typeof adopt>[0]), []),
  );
  useEffect(() => {
    adopt(editor.getActive());
  }, []);

  // Vista previa en vivo mientras se mueven los deslizadores; al soltar se actualiza el sticker colocado.
  const livePreview = useMemo(() => debounce(() => void regenerate({ place: false }), 120), []);
  const live = (patch: Partial<StickerOpts>) => {
    setOpts(patch);
    livePreview();
  };
  const apply = (patch: Partial<StickerOpts>) => {
    setOpts(patch);
    void regenerate();
  };

  const fromFile = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    try {
      const url = await editor.toDataURL(f);
      const img = new Image();
      img.src = url;
      await img.decode();
      await setSource(img, `Foto: ${f.name}`);
    } catch (e) {
      console.error(e);
      editor.toast('No se pudo abrir la imagen', 'err');
    }
  };
  const fromSelection = () => {
    const img = editor.getActiveImage();
    if (!img) return editor.toast('Seleccioná una imagen del diseño');
    void setSource(editor.getImageCanvas(img), 'Foto: imagen seleccionada del diseño');
  };

  return (
    <>
      <Section title="1. Elegí la foto">
        <Stack>
          <FileButton primary onFiles={(f) => void fromFile(f)}>
            Subí una foto
          </FileButton>
          <Button block onClick={fromSelection}>
            Usar la imagen seleccionada
          </Button>
          <Hint>{label}</Hint>
        </Stack>
      </Section>
      <Section title="2. Ajustá el sticker">
        <Stack>
          <Check checked={opts.auto} onChange={(v) => apply({ auto: v })}>
            Recortar el sujeto automáticamente
          </Check>
          {opts.auto && !services.ai.isSegmentationReady() && (
            <Hint>
              La primera vez se descarga el modelo de IA (unos 4,5 MB) y tarda un poco más. La foto no sale de
              tu dispositivo.
            </Hint>
          )}
          {!opts.auto && (
            <Stack>
              <Hint>Forma si no se recorta:</Hint>
              <Chips
                label="Forma"
                options={[
                  ['rounded', 'Redondeada'],
                  ['circle', 'Círculo'],
                ]}
                value={opts.shape}
                onChange={(v) => apply({ shape: v })}
              />
            </Stack>
          )}
          <Preview canvas={preview} />
          <Slider
            label="Grosor del borde"
            min={0}
            max={40}
            value={opts.thickness}
            format={(v) => `${v} px`}
            onChange={(v) => live({ thickness: v })}
            onCommit={(v) => apply({ thickness: v })}
          />
          <ColorField
            label="Color del borde"
            value={opts.color}
            onChange={(v) => live({ color: v })}
            onCommit={(v) => apply({ color: v })}
          />
          <Check checked={opts.shadow} onChange={(v) => apply({ shadow: v })}>
            Sombra suave
          </Check>
          <Slider
            label="Inclinación"
            min={-15}
            max={15}
            value={opts.rotation}
            format={(v) => `${v}°`}
            onChange={(v) => live({ rotation: v })}
            onCommit={(v) => apply({ rotation: v })}
          />
          <Hint>Si la foto ya es un PNG con fondo transparente, se usa tal cual.</Hint>
        </Stack>
      </Section>
      <Section title="3. Colocalo">
        <Stack>
          <Button primary block onClick={() => void place(true)}>
            Nuevo sticker (512 × 512)
          </Button>
          <Button block onClick={() => void place(false)}>
            Agregar al diseño actual
          </Button>
        </Stack>
      </Section>
      <Section title="Texto">
        <Stack>
          <TextField
            label="Texto del sticker"
            placeholder="Escribí algo corto…"
            value={caption}
            onChange={(v) => useSticker.setState({ caption: v })}
          />
          <Chips
            label="Fuente"
            options={[
              ['Bangers', 'Bangers'],
              ['Anton', 'Anton'],
            ]}
            value={font}
            onChange={(v) => useSticker.setState({ font: v })}
          />
          <Button block onClick={() => void addCaption(caption, font)}>
            Agregar texto abajo
          </Button>
        </Stack>
      </Section>
      <Section title="Descargar">
        <Stack>
          <Button block icon="download" onClick={() => void exportPNG()}>
            Descargar sticker PNG
          </Button>
          <Button
            block
            icon="download"
            className="py-2 text-center leading-tight whitespace-normal!"
            onClick={() => void exportWhatsApp()}
          >
            Descargar para WhatsApp (WebP 512×512)
          </Button>
          <Hint>
            WhatsApp pide 512 × 512 px, fondo transparente y menos de 100 KB. Dejá unos 16 px de margen.
          </Hint>
          {lastExport && (
            <p
              data-testid="sticker-size"
              aria-live="polite"
              className={cx('m-0 text-[12.5px]', lastExport.ok ? 'text-ok' : 'text-err')}
            >
              Última descarga: {lastExport.text}
            </p>
          )}
        </Stack>
      </Section>
      <Section title="Insignias listas">
        <Stack>
          <Badges />
          <Hint>Un toque y se suman al diseño. Funcionan sin foto.</Hint>
        </Stack>
      </Section>
    </>
  );
}
