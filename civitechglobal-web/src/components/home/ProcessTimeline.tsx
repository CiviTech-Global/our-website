import { useEffect, useRef } from 'react';
import { BadgeCheck, CalendarCheck, ClipboardCheck } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { toPersianDigits } from '@/i18n/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';

/**
 * The process timeline, choreographed.
 *
 * What GSAP's ScrollTrigger adds over the previous hand-rolled rAF listener:
 * the spine's fill is scrubbed (tied to scroll position with a small lag, so
 * it feels attached to the scrollbar rather than chasing it), and each step
 * lights its node as the fill passes it — the reader's eye is led down the
 * rail instead of merely watching it grow.
 *
 * Every tween is created inside `gsap.matchMedia('(prefers-reduced-motion:
 * no-preference)')`: under reduced motion no tween exists at all — nothing
 * is ever hidden waiting to animate — and the fill simply stands at full.
 * The section is lazy-loaded from the home page precisely so this module's
 * gsap import stays out of the landing bundle.
 */
export function ProcessTimeline() {
  const { t, locale } = useLocale();
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const fill = section.querySelector<HTMLElement>('.timeline-fill');
    const steps = Array.from(section.querySelectorAll<HTMLElement>('[data-step]'));

    let cancelled = false;
    let revert: (() => void) | null = null;

    // gsap arrives by dynamic import: this section is in the eager home
    // chunk, and gsap must not be. By the time a reader scrolls here the
    // 'motion' chunk (shared with SmoothScroll) is long since in memory.
    void import('@/lib/motion/gsap').then(({ gsap, ScrollTrigger }) => {
      if (cancelled) return;

      // Under reduced motion: fill the spine statically, light every node,
      // and create no tween at all.
      const mm = gsap.matchMedia();
      revert = () => mm.revert();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (fill) {
          gsap.fromTo(
            fill,
            { scaleY: 0 },
            {
              scaleY: 1,
              ease: 'none',
              // scrub 0.6: the fill trails the scrollbar by a fraction of a
              // second — attached, not glued.
              scrollTrigger: {
                trigger: steps[0]?.parentElement ?? section,
                start: 'top 78%',
                end: 'bottom 45%',
                scrub: 0.6,
              },
            }
          );
        }
        for (const step of steps) {
          // The entrance: the step rises into place as it arrives.
          gsap.fromTo(
            step,
            { opacity: 0, y: 28 },
            {
              opacity: 1,
              y: 0,
              duration: 0.55,
              ease: 'power2.out',
              scrollTrigger: { trigger: step, start: 'top 85%' },
            }
          );
          // The lighting, independent of the entrance so scrolling back
          // un-lights the node without replaying the rise. toggleClass
          // flips `is-lit` on at `start` and off at `end` — both
          // directions handled by the trigger itself.
          ScrollTrigger.create({
            trigger: step,
            start: 'top 62%',
            end: 'bottom 28%',
            toggleClass: { targets: step, className: 'is-lit' },
          });
        }
      });
    });

    return () => {
      cancelled = true;
      revert?.();
    };
  }, []);

  const steps = [
    { title: t.home.step1Title, desc: t.home.step1Desc },
    { title: t.home.step2Title, desc: t.home.step2Desc },
    { title: t.home.step3Title, desc: t.home.step3Desc },
    { title: t.home.step4Title, desc: t.home.step4Desc },
  ];

  const promises = [
    { icon: ClipboardCheck, title: t.home.promise1Title, desc: t.home.promise1Desc },
    { icon: CalendarCheck, title: t.home.promise2Title, desc: t.home.promise2Desc },
    { icon: BadgeCheck, title: t.home.promise3Title, desc: t.home.promise3Desc },
  ];

  return (
    <section ref={sectionRef} className="py-12">
      <AnimatedSection className="mb-12">
        <p className="eyebrow">{t.home.processEyebrow}</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-extrabold text-text-primary sm:text-4xl">
          {t.home.processTitle}
        </h2>
        <p className="mt-3 max-w-2xl text-text-secondary">{t.home.processSubtitle}</p>
      </AnimatedSection>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="relative">
          {/* The rail: a hairline with the gradient fill drawn inside it,
              scrubbed by ScrollTrigger (above). */}
          <div className="timeline-rail" aria-hidden="true">
            <div className="timeline-fill" />
          </div>
          <ol className="flex flex-col gap-10">
            {steps.map((step, i) => (
              <li key={step.title} data-step className="relative ps-12">
                <span
                  aria-hidden="true"
                  className="step-node absolute start-0 top-0 flex size-9 items-center justify-center rounded-full border border-brand-green-200 bg-brand-green-50 text-sm font-bold tabular-nums text-brand-green-700 transition-[box-shadow,border-color,transform] duration-(--duration-slow) ltr:left-0 rtl:right-0 dark:border-brand-green-400/40 dark:bg-surface-100 dark:text-brand-green-300"
                >
                  {locale === 'fa' ? toPersianDigits(i + 1) : i + 1}
                </span>
                <h3 className="text-xl font-bold text-text-primary">{step.title}</h3>
                <p className="mt-2 max-w-xl leading-7 text-text-secondary">{step.desc}</p>
              </li>
            ))}
          </ol>
        </div>

        {/* The collaboration promises, stacked beside the rail. */}
        <div className="flex flex-col justify-center gap-4">
          {promises.map((promise, i) => (
            <AnimatedSection key={promise.title} delay={i * 0.08}>
              <div className="glass rounded-2xl p-5 shadow-soft">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-brand-green-50 text-brand-green-700 dark:bg-brand-green-400/10 dark:text-brand-green-300">
                    <promise.icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="font-bold text-text-primary">{promise.title}</h3>
                </div>
                <p className="mt-2 text-sm leading-6 text-text-secondary">{promise.desc}</p>
              </div>
            </AnimatedSection>
          ))}
        </div>
      </div>
    </section>
  );
}
