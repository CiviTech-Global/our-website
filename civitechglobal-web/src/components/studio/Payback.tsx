import { useId, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { fill, formatNumber } from '@/lib/jobFormat';
import { AnimatedSection } from '@/components/ui/AnimatedSection';

const WEEKS = 52;

/**
 * What the time in a repeated job is worth in a year, from the reader's own three
 * figures. Nothing here is our estimate: the sum is printed under the result,
 * and the figure travels to the request, so the first call starts from what
 * the problem is worth and not from an hourly rate.
 */
export function Payback() {
  const { t, locale } = useLocale();
  const s = t.studio;
  // Toman in Persian, dollars elsewhere: an hour's cost has a different scale.
  const wage = locale === 'fa' ? { min: 50_000, max: 2_000_000, step: 50_000, start: 200_000 } : { min: 5, max: 150, step: 5, start: 25 };
  const [people, setPeople] = useState(3);
  const [hours, setHours] = useState(10);
  const [cost, setCost] = useState(wage.start);

  const number = (value: number) => formatNumber(value, locale);
  const money = (value: number) => fill(s.payMoney, { n: number(value) });
  const yearly = people * hours * WEEKS * cost;
  const figures = { people: number(people), hours: number(hours), cost: money(yearly) };

  return (
    <AnimatedSection className="py-10 lg:py-14">
      <section className="payback lit-panel">
        <div>
          <h2>{s.payTitle}</h2>
          <p className="mt-3 leading-loose">{s.payBody}</p>
          <div className="mt-7 grid gap-6">
            <Slider label={s.payPeople} shown={number(people)} value={people} onChange={setPeople} min={1} max={50} step={1} />
            <Slider label={s.payHours} shown={number(hours)} value={hours} onChange={setHours} min={1} max={40} step={1} />
            <Slider label={s.payCost} shown={money(cost)} value={cost} onChange={setCost} min={wage.min} max={wage.max} step={wage.step} />
          </div>
        </div>
        <div className="payback__sum">
          <p>{s.payYear}</p>
          <output className="payback__figure">{money(yearly)}</output>
          <p>{fill(s.payHalf, { cost: money(yearly / 2) })}</p>
          <Link to={`/start-project?${new URLSearchParams({ need: fill(s.payNeed, figures) })}`} className="aura-invert-pill mt-6 justify-center">
            {s.payCta}
            <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </Link>
          <p className="mt-4 text-sm">{s.payHow}</p>
        </div>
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

function Slider({
  label,
  shown,
  value,
  onChange,
  ...range
}: {
  label: string;
  shown: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id}>{label}</label>
        <span className="shrink-0 whitespace-nowrap text-lg font-bold" aria-hidden="true">
          {shown}
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="payback__range"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-valuetext={shown}
        style={{ '--at': `${((value - range.min) / (range.max - range.min)) * 100}%` } as React.CSSProperties}
        {...range}
      />
    </div>
  );
}
