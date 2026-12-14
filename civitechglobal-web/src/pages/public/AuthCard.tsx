import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useLocale } from '@/i18n/LocaleProvider';
import { Card } from '@/components/ui/Card';
import { BrandMark } from '@/components/ui/BrandMark';

export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { t } = useLocale();
  return (
    <div className="relative flex min-h-[calc(100vh-6rem)] items-center justify-center overflow-hidden px-4 py-10 sm:py-16">
      <div
        className="pointer-events-none absolute inset-0 -z-10 opacity-60"
        style={{
          background:
            'radial-gradient(600px circle at 20% 20%, color-mix(in oklch, var(--color-brand-green-500) 12%, transparent), transparent 60%), radial-gradient(600px circle at 80% 80%, color-mix(in oklch, var(--color-brand-amber-500) 10%, transparent), transparent 60%)',
        }}
        aria-hidden="true"
      />
      <div
        className="ct-enter w-full max-w-md"
      >
        <Card className="p-8">
          <div className="mb-6 text-center">
            <Link to="/" className="mb-5 inline-flex flex-col items-center gap-2 text-sm font-semibold text-text-secondary">
              <BrandMark className="size-12 object-contain" />
              <span>{t.common.brand}</span>
            </Link>
            <h1 className="detail-title">{title}</h1>
            <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>
          </div>
          {children}
        </Card>
      </div>
    </div>
  );
}
