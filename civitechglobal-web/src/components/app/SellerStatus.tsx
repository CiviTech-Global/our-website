import { Link } from 'react-router';
import { Clock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { useAuth } from '@/contexts/AuthProvider';
import { useOwnVerification } from '@/api/marketplace';
import { cn } from '@/lib/utils';

/** Staff accounts are known to the company and are never asked to verify. */
export function isStaffRole(role: string | undefined): boolean {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

/**
 * The seller status, said once at the top of the Sell area.
 *
 * Verification is asked only before something goes up for sale, so this
 * card is the single place the dashboard mentions it: every Sell screen
 * stays open to look at and prepare in, and nothing outside Sell ever asks.
 * It speaks only while there is something to do or to wait for: a verified
 * seller, or staff, see nothing.
 */
export function SellerStatus() {
  const { t } = useLocale();
  const n = t.dashNav;
  const { user } = useAuth();
  const staff = isStaffRole(user?.role);
  const { data } = useOwnVerification(!staff);
  const status = data?.status ?? 'UNVERIFIED';
  if (staff || status === 'APPROVED') return null;

  const tone =
    status === 'PENDING'
        ? { icon: <Clock />, body: n.sellerPending, ring: 'border-status-info-border bg-status-info-bg', ink: 'text-status-info' }
        : status === 'REJECTED'
          ? { icon: <ShieldAlert />, body: n.sellerRejected, ring: 'border-status-warning-border bg-status-warning-bg', ink: 'text-status-warning' }
          : { icon: <ShieldCheck />, body: n.sellerNeeded, ring: 'border-app-border bg-app-subtle', ink: 'text-app-primary' };

  const cta = status === 'UNVERIFIED' ? n.sellerCta : n.sellerCtaView;

  return (
    <section aria-label={n.sellerTitle} className={cn('mb-2 mt-1 rounded-xl border p-3', tone.ring)}>
      <p className={cn('flex items-center gap-1.5 text-label font-semibold [&_svg]:size-4', tone.ink)}>
        {tone.icon}
        {n.sellerTitle}
      </p>
      <p className="mt-1 text-label leading-5 text-app-text-3">{tone.body}</p>
      <Link to="/dashboard/verification" className="mt-2 inline-block text-label font-semibold text-app-primary hover:underline">
        {cta}
      </Link>
    </section>
  );
}
