// Controles de "foto en marco" que comparten Diseños y Collage: zoom, quitar y separar.
import { editor } from '@/core/editor';
import { useSelection } from '@/core/hooks';
import { detachPhoto, isFramedPhoto, removePhoto, setPhotoZoom } from '@/lib/photofit';
import { Button, Hint, Section, Slider, Stack } from '@/ui/kit';
import { useSynced } from '@/ui/useSynced';
import { useScrollIntoViewOnShow } from './useScrollOnShow';

export function PhotoControls() {
  const sel = useSelection();
  const photo = isFramedPhoto(sel) ? sel : null;
  const [zoom, setZoom] = useSynced(Math.round((photo?.erData.zoom ?? 1) * 100));
  const ref = useScrollIntoViewOnShow(!!photo);
  if (!photo) return null;
  return (
    <div ref={ref}>
      <Section title="Foto en el marco">
        <Stack>
          <Slider
            label="Zoom de la foto"
            min={100}
            max={400}
            value={zoom}
            format={(v) => `${v}%`}
            onChange={(v) => {
              setZoom(v);
              setPhotoZoom(photo, v / 100);
            }}
            onCommit={() => editor.commit()}
          />
          <Hint>Arrastrá la foto para encuadrarla dentro del marco.</Hint>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={() => removePhoto(photo)}>Quitar foto</Button>
            <Button onClick={() => detachPhoto(photo)}>Separar del marco</Button>
          </div>
        </Stack>
      </Section>
    </div>
  );
}
