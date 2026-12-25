import { Link } from 'react-router';
import { ArrowRight, TrendingUp } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { SectionHead } from '@/components/ui/SectionHead';
import { LiveStage, VIGNETTES, type RangeKind } from './Live';

/**
 * Where each kind sits on the twelve-column board: the phone stands tall in
 * the middle of the first two rows, so the board has a centre.
 */
const BOARD: Array<{ kind: RangeKind; place: string }> = [
  { kind: 'web', place: 'lg:col-span-5' },
  { kind: 'mobile', place: 'lg:col-span-3 lg:row-span-2' },
  { kind: 'systems', place: 'lg:col-span-4' },
  { kind: 'data', place: 'lg:col-span-5' },
  { kind: 'ai', place: 'lg:col-span-4' },
  { kind: 'integration', place: 'lg:col-span-4' },
  { kind: 'design', place: 'lg:col-span-4' },
  { kind: 'rescue', place: 'lg:col-span-4' },
];

/** The two cards in full colour; the rest are paper. */
const BOLD: Partial<Record<RangeKind, string>> = { mobile: 'range-card--night', integration: 'range-card--blue' };

/**
 * The range: eight kinds of software, each one shown working and sold as the
 * system that solves one expensive problem, with the figure that proves it.
 *
 * Visitors judge what a company does by the examples on its page, so the
 * board shows the whole spread at once and ends on an open door. Each card
 * starts a request that already knows its kind.
 */
export function WhatWeBuild() {
  const { t } = useLocale();
  const s = t.studio;

  return (
    <section id="services" className="scroll-mt-24 py-14 lg:py-20">
      <SectionHead title={s.rangeTitle} subtitle={s.rangeBody} />
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-12">
        {BOARD.map(({ kind, place }, i) => {
          const Vignette = VIGNETTES[kind];
          return (
            <li key={kind} className={place}>
              <AnimatedSection delay={(i % 3) * 0.07} className="h-full">
                <Link to={`/start-project?package=${kind}`} className={cn('aura-card aura-lift range-card', `range-card--${kind}`, BOLD[kind])}>
                  <LiveStage className="range-card__stage aura-dots">
                    <Vignette />
                  </LiveStage>
                  <p className="range-card__kind">{s.kinds[kind].title}</p>
                  <h3>{s.kinds[kind].name}</h3>
                  <p>{s.kinds[kind].line}</p>
                  <p className="range-card__gain">
                    <TrendingUp className="rtl:-scale-x-100" aria-hidden="true" />
                    <span>
                      {s.gainLabel}: <b>{s.kinds[kind].gain}</b>
                    </span>
                  </p>
                </Link>
              </AnimatedSection>
            </li>
          );
        })}
        <li className="col-span-2 lg:col-span-12">
          <Link to="/start-project?package=custom" className="range-other group">
            <span className="text-lg font-bold text-text-primary sm:text-xl">{s.otherTitle}</span>
            <span className="inline-flex items-center gap-2 font-semibold text-accent-text group-hover:underline">
              {s.otherCta}
              <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
            </span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
