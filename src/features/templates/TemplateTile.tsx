import { cx } from '@/ui/cx';
import type { TemplateDef } from './library';
import { templateRatio } from './ratios';
import { useLazyThumb } from './useLazyThumb';

/** Mosaico de una plantilla. `natural`: la miniatura ocupa todo el ancho con su proporción real (portada). */
export function TemplateTile({
  tpl,
  onPick,
  natural = false,
}: {
  tpl: TemplateDef;
  onPick: () => void;
  natural?: boolean;
}) {
  const { ref, thumb } = useLazyThumb(tpl);
  return (
    <button
      ref={ref}
      type="button"
      title={`Usar plantilla: ${tpl.name}`}
      data-id={tpl.id}
      onClick={onPick}
      className={cx('group grid w-full min-w-0 gap-1.5 text-left', natural && 'mb-5 break-inside-avoid')}
    >
      <span
        style={natural ? { aspectRatio: templateRatio(tpl) } : undefined}
        className={cx(
          'grid place-items-center overflow-hidden rounded-xl bg-panel2 outline-accent group-hover:outline-2 group-focus-visible:outline-2',
          !natural && 'aspect-[4/3]',
        )}
      >
        {thumb ? (
          <img
            src={thumb}
            alt=""
            decoding="async"
            className={
              natural ? 'block size-full object-cover' : 'block max-h-full max-w-full object-contain'
            }
          />
        ) : (
          <i data-wait="" className="size-5 animate-spin rounded-full border-2 border-line border-t-accent" />
        )}
      </span>
      <span className="truncate text-[13px] font-semibold">{tpl.name}</span>
    </button>
  );
}
