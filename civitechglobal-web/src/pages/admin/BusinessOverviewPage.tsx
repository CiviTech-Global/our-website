import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Search, Store, UserPlus } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatDate } from '@/i18n/utils';
import { useDocumentTitle } from '@/lib/documentTitle';
import { useListControls } from '@/lib/useListControls';
import { apiMessage } from '@/lib/apiMessage';
import { useToast } from '@/contexts/ToastContext';
import { useShopOwnerSearch, useShopQueue } from '@/api/trademaster';
import {
  useAddBusinessMember,
  useBusinessOverview,
  useRemoveBusinessMember,
  type BusinessMember,
  type BusinessMemberRole,
  type ModuleRecentItem,
  type ModuleSlice,
} from '@/api/businesses';
import { moderationVariant, stateVariant } from '@/lib/marketplace';
import { PageHeader } from '@/components/app/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';

/**
 * Staff: the business overview — one merchant's whole footprint on the
 * platform. There is no business search endpoint of its own; the shop desk's
 * queue is the same table (a shop IS the business), so the picker reuses it.
 * Counts and five recent rows per module; the module's own queue stays where
 * a full list lives.
 */
export default function BusinessOverviewPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useLocale();
  useDocumentTitle(t.bizOverview.title);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t.bizOverview.title} description={t.bizOverview.subtitle} className="mb-0" />
      <BusinessPicker activeId={id} />
      {id ? <Overview id={id} /> : <PickHint />}
    </div>
  );
}

function PickHint() {
  const { t } = useLocale();
  return <EmptyState title={t.bizOverview.title} description={t.bizOverview.pickHint} />;
}

/** Find the business: the shop queue's search, which is the same table. */
function BusinessPicker({ activeId }: { activeId: string | undefined }) {
  const { t } = useLocale();
  const navigate = useNavigate();
  const controls = useListControls({ pageSize: 8 });
  const queue = useShopQueue({ search: controls.search || undefined, page: controls.page, pageSize: 8 });

  return (
    <Card>
      <div className="flex flex-col gap-3">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-app-text-4"
            aria-hidden="true"
          />
          <Input
            value={controls.searchInput}
            onChange={(e) => controls.setSearch(e.target.value)}
            placeholder={t.bizOverview.searchPlaceholder}
            className="ps-9"
            aria-label={t.bizOverview.searchPlaceholder}
          />
        </div>
        {queue.data && queue.data.items.length === 0 && (
          <p className="text-body text-app-text-3">{t.bizOverview.noResults}</p>
        )}
        {queue.data && queue.data.items.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {queue.data.items.map((shop) => (
              <li key={shop.id}>
                <Button
                  variant={shop.id === activeId ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => navigate(`/admin/businesses/${shop.id}`)}
                >
                  <Store className="size-4" aria-hidden="true" />
                  {shop.name}
                  <span className="text-xs opacity-70">{shop.code}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function Overview({ id }: { id: string }) {
  const { t, locale } = useLocale();
  const b = t.bizOverview;
  const { data, isLoading, isError } = useBusinessOverview(id);

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label={t.common.loading} />
      </div>
    );
  }

  if (isError || !data) {
    return <Card className="border-status-error-border text-body text-app-text-3">{b.loadError}</Card>;
  }

  const { business, members, modules } = data;
  const ownerName = [business.owner.firstName, business.owner.lastName].filter(Boolean).join(' ') || business.owner.email;

  const sections: { key: keyof typeof modules; label: string; linkFor?: (item: ModuleRecentItem) => string | null }[] = [
    { key: 'jobPosts', label: b.modJobPosts },
    { key: 'freelanceProjects', label: b.modFreelanceProjects },
    {
      key: 'insuranceRequests',
      label: b.modInsuranceRequests,
      linkFor: (item) => `/admin/requests/${item.id}`,
    },
    {
      key: 'projectRequests',
      label: b.modProjectRequests,
      linkFor: (item) => `/admin/projects/${item.id}`,
    },
    { key: 'consultationRequests', label: b.modConsultationRequests },
    { key: 'services', label: b.modServices },
    { key: 'contactMessages', label: b.modContactMessages },
    { key: 'companies', label: b.modCompanies },
  ];

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>{business.name}</CardTitle>
              <CardDescription>
                {business.businessCategory?.name ?? business.industry ?? '—'}
                {business.city ? ` · ${business.city}` : ''}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">
                {b.codeLabel}: <span className="ltr font-mono">{business.code}</span>
              </Badge>
              <Badge variant={moderationVariant(business.moderationStatus)}>{business.moderationStatus}</Badge>
              <Badge variant={stateVariant(business.state)}>{business.state}</Badge>
            </div>
          </div>
        </CardHeader>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-text-muted">{b.ownerLabel}</dt>
            <dd className="mt-1 text-sm text-text-primary">
              {ownerName} <span className="ltr text-text-muted">{business.owner.email}</span>
            </dd>
          </div>
        </dl>
      </Card>

      <MembersCard businessId={business.id} members={members} ownerId={business.owner.id} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {sections.map((section) => (
          <ModuleCard
            key={section.key}
            title={section.label}
            slice={modules[section.key]}
            linkFor={section.linkFor}
            locale={locale}
          />
        ))}
      </div>
    </>
  );
}

/** A recent row's human name, whatever this module calls it. */
function itemName(item: ModuleRecentItem): string {
  return item.title ?? item.name ?? item.fullName ?? item.subject ?? item.topic ?? item.code ?? item.trackingCode ?? '—';
}

function ModuleCard({
  title,
  slice,
  linkFor,
  locale,
}: {
  title: string;
  slice: ModuleSlice;
  linkFor?: (item: ModuleRecentItem) => string | null;
  locale: ReturnType<typeof useLocale>['locale'];
}) {
  const { t } = useLocale();
  const b = t.bizOverview;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{title}</CardTitle>
          <Badge variant={slice.count > 0 ? 'info' : 'default'}>{slice.count}</Badge>
        </div>
      </CardHeader>
      {slice.recent.length === 0 ? (
        <CardDescription>{b.moduleEmpty}</CardDescription>
      ) : (
        <ul className="divide-y divide-app-border-light">
          {slice.recent.map((item) => {
            const to = linkFor?.(item) ?? null;
            const name = itemName(item);
            return (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                {to ? (
                  <Link to={to} className="min-w-0 truncate text-app-primary hover:underline">
                    {name}
                  </Link>
                ) : (
                  <span className="min-w-0 truncate text-app-text">{name}</span>
                )}
                <span className="shrink-0 text-xs text-app-text-4">{formatDate(item.createdAt, locale)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

const DESK_ROLES: BusinessMemberRole[] = ['MANAGER', 'STAFF'];

function MembersCard({
  businessId,
  members,
  ownerId,
}: {
  businessId: string;
  members: BusinessMember[];
  ownerId: string;
}) {
  const { t, locale } = useLocale();
  const b = t.bizOverview;
  const { showToast } = useToast();
  const add = useAddBusinessMember(businessId);
  const remove = useRemoveBusinessMember(businessId);

  const [term, setTerm] = useState('');
  const [picked, setPicked] = useState<{ id: string; label: string } | null>(null);
  const [role, setRole] = useState<BusinessMemberRole>('STAFF');
  const [confirming, setConfirming] = useState<string | null>(null);
  const options = useShopOwnerSearch(term);

  const roleLabel: Record<BusinessMemberRole, string> = {
    OWNER: b.roleOwner,
    MANAGER: b.roleManager,
    STAFF: b.roleStaff,
  };

  async function handleAdd() {
    if (!picked) return;
    try {
      await add.mutateAsync({ userId: picked.id, role });
      setPicked(null);
      setTerm('');
      showToast(b.added, 'success');
    } catch (error) {
      showToast(apiMessage(error, b.addError), 'error');
    }
  }

  async function handleRemove(userId: string) {
    try {
      await remove.mutateAsync(userId);
      setConfirming(null);
      showToast(b.removed, 'success');
    } catch (error) {
      showToast(apiMessage(error, b.addError), 'error');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{b.membersTitle}</CardTitle>
      </CardHeader>

      {members.length === 0 ? (
        <CardDescription>{b.moduleEmpty}</CardDescription>
      ) : (
        <ul className="divide-y divide-app-border-light">
          {members.map((member) => {
            const name =
              [member.user.firstName, member.user.lastName].filter(Boolean).join(' ') ||
              member.user.username ||
              member.user.email;
            // The owner is the accountable account, not a membership the desk
            // hands out — removing them from here is not a thing.
            const removable = member.userId !== ownerId;
            return (
              <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium text-app-text">{name}</span>{' '}
                  <span className="ltr text-app-text-4">{member.user.email}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Badge variant={member.role === 'OWNER' ? 'success' : 'default'}>{roleLabel[member.role]}</Badge>
                  <span className="text-xs text-app-text-4">{formatDate(member.createdAt, locale)}</span>
                  {removable &&
                    (confirming === member.userId ? (
                      <>
                        <Button
                          variant="danger"
                          size="sm"
                          isLoading={remove.isPending}
                          onClick={() => handleRemove(member.userId)}
                        >
                          {b.removeConfirm}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>
                          {t.common.cancel}
                        </Button>
                      </>
                    ) : (
                      <Button variant="ghost" size="sm" onClick={() => setConfirming(member.userId)}>
                        {b.remove}
                      </Button>
                    ))}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {/* Add: the desk's existing member search (by name, email or username),
          then a role. The server refuses duplicates and unknown users. */}
      <div className="mt-4 border-t border-app-border-light pt-4">
        <p className="mb-2 text-body font-medium text-app-text">{b.addMemberTitle}</p>
        {picked ? (
          <div className="flex flex-wrap items-end gap-3">
            <Badge variant="info">{picked.label}</Badge>
            <div className="w-40">
              <FormField label={b.roleLabel} htmlFor="member-role">
                <Select id="member-role" value={role} onChange={(e) => setRole(e.target.value as BusinessMemberRole)}>
                  {DESK_ROLES.map((value) => (
                    <option key={value} value={value}>
                      {roleLabel[value]}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>
            <Button size="sm" isLoading={add.isPending} onClick={handleAdd}>
              <UserPlus className="size-4" aria-hidden="true" />
              {b.addButton}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setPicked(null)}>
              {t.common.cancel}
            </Button>
          </div>
        ) : (
          <>
            <Input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder={b.userSearchPlaceholder}
              className="max-w-md"
              aria-label={b.addMemberTitle}
            />
            {options.data && options.data.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {options.data
                  .filter((option) => !members.some((member) => member.userId === option.id))
                  .map((option) => {
                    const label =
                      [option.firstName, option.lastName].filter(Boolean).join(' ') || option.username || option.email;
                    return (
                      <li key={option.id}>
                        <Button variant="outline" size="sm" onClick={() => setPicked({ id: option.id, label })}>
                          {label}
                        </Button>
                      </li>
                    );
                  })}
              </ul>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
