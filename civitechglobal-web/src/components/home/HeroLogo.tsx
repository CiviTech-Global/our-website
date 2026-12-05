import { useLocale } from '@/i18n/LocaleProvider';
import { BrandMark } from '@/components/ui/BrandMark';

/**
 * The hero's centrepiece: the emblem held in a ring. A soft firouzeh glow
 * sits behind it and a faint halo rides its edge, so the mark reads on both
 * themes. The colourful mark carries the light theme; the white one is for
 * the dark theme, where colour on a dark ground loses its contrast. The
 * dashed outer ring turns slowly; the fine inner ring stays still. Reduced
 * motion stops the turn (global kill-switch).
 */
export function HeroLogo() {
  const { t } = useLocale();

  return (
    <div className="mx-auto flex w-full max-w-[30rem] flex-col items-center lg:max-w-none">
      <div className="relative aspect-square w-full">
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full border border-dashed border-brand-green-400/60 motion-safe:animate-[spin_60s_linear_infinite]"
        />
        <span aria-hidden="true" className="absolute inset-[6%] rounded-full border border-border-default" />
        <span
          aria-hidden="true"
          className="absolute inset-[10%] rounded-full"
          style={{
            background:
              'radial-gradient(closest-side, color-mix(in oklch, var(--color-brand-green-400) 28%, transparent), transparent)',
          }}
        />
        <div
          role="img"
          aria-label={t.common.brand}
          className="absolute inset-[16%] flex items-center justify-center"
        >
          <BrandMark className="size-full object-contain drop-shadow-[0_0_22px_color-mix(in_oklch,var(--color-brand-green-400)_50%,transparent)]" />
        </div>
      </div>

      {/* The name, under the mark: the navbar dropped the wordmark for room,
          so the brand says itself here, in the display face, with the same
          gradient the wordmark carried in the bar. */}
      <p className="gradient-text mt-5 text-center font-display text-2xl font-bold">
        {t.common.brand}
      </p>
    </div>
  );
}
