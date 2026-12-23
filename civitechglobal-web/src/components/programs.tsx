import type { ReactNode } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatDate } from '@/i18n/utils';
import { toman } from '@/lib/planFormat';
import type { MyEnrollment, ProgramCard } from '@/api/programs';

/** "Free", or the price in Toman. */
export function ProgramPrice({ price }: { price: string }) {
  const { t, locale } = useLocale();
  return <>{price === '0' ? t.programs.free : `${toman(price, locale)} ${t.payments.irt}`}</>;
}

/** Who, where and when: only what the program says. */
export function ProgramFacts({
  program,
  muted,
  className,
}: {
  program: ProgramCard | MyEnrollment['program'];
  /** The label colour of the surface it sits on. */
  muted: string;
  className?: string;
}) {
  const { t, locale } = useLocale();
  const p = t.programs;
  const date = (value: string | null) => value && formatDate(value, locale);
  const facts: [string, ReactNode][] = [
    [p.instructor, program.instructor],
    [p.schedule, program.schedule],
    [p.location, program.location],
    [p.startsAt, date(program.startsAt)],
    [p.endsAt, date(program.endsAt)],
    [p.closesAt, date(program.registrationClosesAt)],
  ];
  return (
    <dl className={className}>
      {facts
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <div key={label}>
            <dt className={muted}>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
    </dl>
  );
}
