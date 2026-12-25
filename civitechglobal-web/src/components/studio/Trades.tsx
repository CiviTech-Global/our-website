import { useLocale } from '@/i18n/LocaleProvider';

/**
 * Who it is for, in two rows passing each other. The moving copies are for the
 * eye; a screen reader gets the list once, in order. Hovering stops them, and
 * under reduced motion they rest as wrapped rows (index.css).
 */
export function Trades() {
  const { t } = useLocale();
  const trades = t.studio.trades;
  const half = Math.ceil(trades.length / 2);

  return (
    <section className="py-10 lg:py-14">
      <h2 className="mx-auto mb-8 max-w-2xl text-center text-xl font-bold leading-relaxed text-text-primary sm:text-2xl sm:leading-relaxed">
        {t.studio.tradesTitle}
      </h2>
      <ul className="sr-only">
        {trades.map((trade) => (
          <li key={trade}>{trade}</li>
        ))}
      </ul>
      <div className="flex flex-col gap-3" aria-hidden="true">
        {[trades.slice(0, half), trades.slice(half)].map((row, i) => (
          <div key={i} className={i ? 'marquee marquee--back' : 'marquee'}>
            <div className="marquee-track gap-3 pe-3">
              {[...row, ...row, ...row, ...row].map((trade, n) => (
                <span key={n} data-copy={n < row.length ? undefined : ''} className="aura-chip">
                  {trade}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
