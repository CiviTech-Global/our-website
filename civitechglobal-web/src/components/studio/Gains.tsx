import { useLocale } from '@/i18n/LocaleProvider';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { Floaters } from './Live';

/** What the reader ends up with: the page's one panel in full colour. */
export function Gains() {
  const s = useLocale().t.studio;
  return (
    <AnimatedSection className="py-10 lg:py-14">
      <section className="gains lit-panel">
        <Floaters places={[[5, 17, -14], [95, 15, 12], [96, 86, -10], [4, 84, 9]]} className="max-lg:hidden" />
        <h2>{s.gainTitle}</h2>
        <dl>
          {s.gains.map(([word, line]) => (
            <div key={word}>
              <dt>{word}</dt>
              <dd>{line}</dd>
            </div>
          ))}
        </dl>
      </section>
    </AnimatedSection>
  );
}
