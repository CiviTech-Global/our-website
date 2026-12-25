import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';
import { useTypedIdeas } from './useTypedIdeas';

/**
 * The first step, in the page itself: one sentence about what the reader
 * wants built. It travels to the request page, which already has it written
 * down and asks only who to call.
 *
 * Always drawn on a night surface (the hero, the closing band), so its colours
 * are fixed rather than themed.
 */
export function NeedForm({ className }: { className?: string }) {
  const { t } = useLocale();
  const navigate = useNavigate();
  const id = useId();
  const [need, setNeed] = useState('');
  const [touched, setTouched] = useState(false);
  const idea = useTypedIdeas(t.studio.needIdeas, !touched);

  function start(event: FormEvent) {
    event.preventDefault();
    const text = need.trim();
    navigate(text ? `/start-project?${new URLSearchParams({ need: text })}` : '/start-project');
  }

  return (
    <form onSubmit={start} className={cn('w-full', className)}>
      <label htmlFor={id} className="block text-sm font-semibold text-white">
        {t.studio.needLabel}
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          value={need}
          onChange={(event) => setNeed(event.target.value)}
          onFocus={() => setTouched(true)}
          maxLength={500}
          placeholder={idea}
          autoComplete="off"
          className="h-13 min-w-0 shrink-0 rounded-2xl border border-white/60 bg-white px-4 text-base text-[#14254d] sm:shrink sm:flex-1 placeholder:text-[#4a5875]"
        />
        <button type="submit" className="primary-pill h-13 justify-center rounded-2xl">
          {t.studio.needCta}
          <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-3 text-sm text-night-text">{t.studio.needNote}</p>
    </form>
  );
}
