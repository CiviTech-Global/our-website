import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { AnimatedSection } from '@/components/ui/AnimatedSection';

/**
 * The problem statement, illuminated word by word as the reader arrives.
 *
 * The section used to be a static heading and paragraph. The insight it
 * carries — "off-the-shelf software makes you bend to it" — is the pivot of
 * the whole landing page, so it earns the page's second performance: the
 * words of the heading stand dim and the scroll itself lights them, a scrub
 * rather than a trigger, so the emphasis is literally in the reader's hands.
 *
 * Words, never letters (Persian is joined script — see KineticWords). Under
 * reduced motion no tween exists and the heading simply stands lit. The
 * module is lazy-loaded from the home page so its gsap import stays out of
 * the landing bundle.
 */
export function PainPointReveal() {
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const words = Array.from(section.querySelectorAll<HTMLElement>('[data-word]'));

    let cancelled = false;
    let revert: (() => void) | null = null;

    // gsap arrives by dynamic import — same reasoning as ProcessTimeline:
    // the eager home chunk must not carry the motion stack.
    void import('@/lib/motion/gsap').then(({ gsap }) => {
      if (cancelled) return;

      const mm = gsap.matchMedia();
      revert = () => mm.revert();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // From dim to lit, staggered across the words, scrubbed to the
        // section's own travel through the viewport.
        gsap.fromTo(
          words,
          { opacity: 0.28 },
          {
            opacity: 1,
            ease: 'none',
            stagger: 0.35,
            scrollTrigger: {
              trigger: section,
              start: 'top 78%',
              end: 'top 30%',
              scrub: 0.5,
            },
          }
        );
      });
    });

    return () => {
      cancelled = true;
      revert?.();
    };
  }, []);

  // Split on spaces only, exactly as KineticWords does: a half-space (ZWNJ)
  // stays inside its word and every word is shaped whole.
  const words = t.home.painTitle.split(/ +/).filter(Boolean);

  return (
    <section ref={sectionRef} className="py-14 text-center">
      <h2 className="mx-auto max-w-3xl font-display text-3xl font-bold leading-snug text-text-primary sm:text-4xl">
        {words.map((word, index) => (
          <span key={`${word}-${index}`} aria-hidden="true" data-word className="inline-block">
            {word}
            {index < words.length - 1 ? ' ' : ''}
          </span>
        ))}
        {/* Screen readers get the sentence once, not the dimmed spans. */}
        <span className="sr-only">{t.home.painTitle}</span>
      </h2>
      <AnimatedSection>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-loose text-text-secondary">
          {t.home.painBody}
        </p>
        <Link
          to="/services"
          className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-brand-green-700 underline-offset-4 hover:underline dark:text-brand-green-300"
        >
          {t.home.painCta}
          <ArrowIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      </AnimatedSection>
    </section>
  );
}
