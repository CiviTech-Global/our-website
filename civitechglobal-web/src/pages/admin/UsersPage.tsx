import { PageHeader } from '@/components/app/PageHeader';
import { useState } from 'react';
import { ShieldCheck, UserPlus, Users as UsersIcon } from 'lucide-react';
import {
  useAdminUsers,
  useCreateAdmin,
  useDeactivateUser,
  usePermissionCatalogue,
  useReactivateUser,
  useSetUserMfa,
  useSetUserPermissions,
  useUpdateUserRole,
  type StaffMfaAction,
} from '@/api/admin';
import { apiMessage } from '@/lib/apiMessage';
import { useLocale } from '@/i18n/LocaleProvider';
import { useDocumentTitle } from '@/lib/documentTitle';
import { useListControls } from '@/lib/useListControls';
import { formatDate } from '@/i18n/utils';
import { useAuth } from '@/contexts/AuthProvider';
import { useToast } from '@/contexts/ToastContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListToolbar } from '@/components/ui/ListToolbar';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import type { AdminUserListItem, Permission } from '@/types/admin';
import type { Translations } from '@/i18n/LocaleProvider';

/**
 * The catalogue comes from the server, so a module may exist that this build
 * has no label for. Falling back to the raw key keeps such a module grantable
 * instead of rendering an empty checkbox nobody can identify.
 */
function moduleLabel(t: Translations, permission: Permission): string {
  return (t.access.modules_ as Record<string, string | undefined>)[permission] ?? permission;
}

const PAGE_SIZE = 10;

/**
 * Staff accounts, and what each one can reach.
 *
 * This page listed users and did nothing else, while the server had endpoints
 * to create staff, change a role, set permissions and deactivate an account —
 * none of which anything called. So the only way to make an admin was to have
 * somebody register as a customer and promote them by hand, and the only way
 * to limit one was to edit the database.
 *
 * Everything that changes an account is SUPER_ADMIN, matching the API, with
 * one exception: an admin holding the `users` module may set two-factor
 * sign-in on a member's account, which is how somebody who lost their phone
 * gets back in.
 */
export default function UsersPage() {
  const { t } = useLocale();
  useDocumentTitle(t.admin.users);
  const { user } = useAuth();
  const { showToast } = useToast();

  const [creating, setCreating] = useState(false);
  const controls = useListControls({ pageSize: PAGE_SIZE, filters: { role: '', status: '' } });
  const { data, isLoading, isError } = useAdminUsers({
    page: controls.page,
    limit: PAGE_SIZE,
    search: controls.search || undefined,
    role: controls.filters.role || undefined,
    status: controls.filters.status || undefined,
  });
  const { data: catalogue } = usePermissionCatalogue();

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t.admin.users}
        description={t.access.pageSubtitle}
        className="mb-2"
        actions={
          isSuperAdmin && (
            <Button type="button" onClick={() => setCreating((open) => !open)}>
              <UserPlus className="size-4" />
              {t.access.newAdmin}
            </Button>
          )
        }
      />

      {creating && isSuperAdmin && (
        <CreateAdminForm
          catalogue={catalogue ?? []}
          onDone={() => {
            setCreating(false);
            showToast(t.access.adminCreated, 'success');
          }}
        />
      )}

      <ListToolbar
        controls={controls}
        searchPlaceholder={t.access.searchUsers}
        total={data?.total}
        isLoading={isLoading}
        filters={
          <>
            <Select
              className="w-40"
              value={controls.filters.role}
              aria-label={t.access.filterRole}
              onChange={(e) => controls.setFilter('role', e.target.value)}
            >
              <option value="">{t.access.filterRoleAll}</option>
              <option value="USER">{t.access.roleUser}</option>
              <option value="ADMIN">{t.access.roleAdmin}</option>
              <option value="SUPER_ADMIN">{t.access.roleSuperAdmin}</option>
            </Select>
            <Select
              className="w-36"
              value={controls.filters.status}
              aria-label={t.access.filterStatus}
              onChange={(e) => controls.setFilter('status', e.target.value)}
            >
              <option value="">{t.access.filterStatusAll}</option>
              <option value="active">{t.access.statusActive}</option>
              <option value="inactive">{t.access.statusInactive}</option>
            </Select>
          </>
        }
      />

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner label={t.common.loading} />
        </div>
      )}

      {isError && !isLoading && (
        <Card>
          <EmptyState icon={<UsersIcon className="size-8" />} title={t.errors.networkError} />
        </Card>
      )}

      <ul className="flex flex-col gap-3">
        {data?.items.map((account) => (
          <li key={account.id}>
            <AccountCard
              account={account}
              catalogue={catalogue ?? []}
              canEdit={isSuperAdmin && account.id !== user?.id}
              canSetMfa={account.id !== user?.id && (isSuperAdmin || account.role === 'USER')}
            />
          </li>
        ))}
      </ul>

      {!isLoading && !isError && data?.items.length === 0 && (
        <EmptyState
          icon={<UsersIcon className="size-8" />}
          title={controls.activeCount > 0 ? t.list.noResults : t.list.empty}
          description={controls.activeCount > 0 ? t.list.noResultsBody : undefined}
        />
      )}

      {(data?.totalPages ?? 1) > 1 && (
        <Pagination
          page={controls.page}
          totalPages={data?.totalPages ?? 1}
          onPageChange={controls.setPage}
        />
      )}
    </div>
  );
}

function AccountCard({
  account,
  catalogue,
  canEdit,
  canSetMfa,
}: {
  account: AdminUserListItem;
  catalogue: Permission[];
  canEdit: boolean;
  canSetMfa: boolean;
}) {
  const { t, locale } = useLocale();
  const { showToast } = useToast();
  const setPermissions = useSetUserPermissions();
  const deactivate = useDeactivateUser();
  const reactivate = useReactivateUser();
  const changeRole = useUpdateUserRole();

  const [draft, setDraft] = useState<Permission[] | null>(null);
  const current = draft ?? account.permissions;
  const dirty = draft !== null && draft.join() !== account.permissions.join();

  // A super admin holds everything implicitly, so showing unticked boxes for
  // it would be a lie about what it can reach.
  const isSuperAdmin = account.role === 'SUPER_ADMIN';
  const isCustomer = account.role === 'USER';
  const deletedByOwner = account.email.endsWith('@deleted.invalid');

  async function run(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      showToast(done, 'success');
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  async function save() {
    try {
      await setPermissions.mutateAsync({ id: account.id, permissions: current });
      setDraft(null);
      // Their sessions were just cut, which is the point — say so, or it looks
      // like nothing happened.
      showToast(t.access.permissionsSaved, 'success');
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-app-text">
            {account.firstName} {account.lastName}
          </p>
          <p className="ltr mt-0.5 text-label text-app-text-4">{account.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {account.isActive === false && <Badge variant="danger">{t.access.deactivated}</Badge>}
          <Badge variant={isSuperAdmin ? 'success' : isCustomer ? 'default' : 'info'}>
            {isSuperAdmin && <ShieldCheck className="size-3.5" aria-hidden="true" />}
            {t.access.roles[account.role]}
          </Badge>
        </div>
      </div>

      <p className="mt-2 text-label text-app-text-4">
        {t.admin.createdOn}: {formatDate(account.createdAt, locale)}
      </p>

      {isSuperAdmin ? (
        <p className="mt-4 text-body text-app-text-3">{t.access.superAdminNote}</p>
      ) : isCustomer ? (
        <p className="mt-4 text-body text-app-text-3">{t.access.customerNote}</p>
      ) : (
        <div className="mt-4 border-t border-app-border-light pt-4">
          <p className="mb-2 text-label text-app-text-4">{t.access.modules}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {catalogue.map((permission) => (
              <label
                key={permission}
                className="flex items-center gap-2 text-body text-app-text"
              >
                <input
                  type="checkbox"
                  className="size-4 rounded border-app-border-light accent-[var(--color-app-primary)]"
                  checked={current.includes(permission)}
                  disabled={!canEdit || setPermissions.isPending}
                  onChange={(event) =>
                    setDraft(
                      event.target.checked
                        ? [...current, permission]
                        : current.filter((value) => value !== permission)
                    )
                  }
                />
                {moduleLabel(t, permission)}
              </label>
            ))}
          </div>

          {canEdit && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={save}
                disabled={!dirty}
                isLoading={setPermissions.isPending}
              >
                {t.common.save}
              </Button>
              {dirty && (
                <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                  {t.common.cancel}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {account.isActive !== false && <MfaControl account={account} canSet={canSetMfa} />}

      {/* Standing: customer or staff, active or not. Any account but the super
          admin's and the viewer's own; one its owner deleted has nothing left
          to restore. */}
      {canEdit && !isSuperAdmin && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-app-border-light pt-4">
          {deletedByOwner ? (
            <Badge variant="default">{t.access.deletedByOwner}</Badge>
          ) : account.isActive === false ? (
            <Button
              type="button"
              variant="outline"
              isLoading={reactivate.isPending}
              onClick={() => run(() => reactivate.mutateAsync(account.id), t.access.reactivatedDone)}
            >
              {t.access.reactivate}
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                isLoading={changeRole.isPending}
                onClick={() =>
                  run(
                    () => changeRole.mutateAsync({ id: account.id, role: isCustomer ? 'ADMIN' : 'USER' }),
                    t.access.roleChanged,
                  )
                }
              >
                {isCustomer ? t.access.makeStaff : t.access.makeCustomer}
              </Button>
              <Button
                type="button"
                variant="ghost"
                isLoading={deactivate.isPending}
                onClick={() => run(() => deactivate.mutateAsync(account.id), t.access.deactivatedDone)}
              >
                {t.access.deactivate}
              </Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

/** Two-factor sign-in on somebody else's account. */
function MfaControl({ account, canSet }: { account: AdminUserListItem; canSet: boolean }) {
  const { t } = useLocale();
  const a = t.access;
  const { showToast } = useToast();
  const setMfa = useSetUserMfa();
  const [asking, setAsking] = useState<StaffMfaAction | null>(null);

  const { mfaEnabled = false, mfaRequired = false } = account;
  const state = mfaEnabled ? (mfaRequired ? a.mfaRequiredOn : a.mfaOn) : mfaRequired ? a.mfaPending : a.mfaOff;
  const actions: [StaffMfaAction, string][] = [];
  if (!mfaRequired) actions.push(['require', a.mfaRequire]);
  if (mfaEnabled && mfaRequired) actions.push(['reset', a.mfaReset]);
  if (mfaEnabled || mfaRequired) actions.push(['off', a.mfaTurnOff]);
  const question = { require: a.mfaRequireConfirm, reset: a.mfaResetConfirm, off: a.mfaOffConfirm };

  async function apply(action: StaffMfaAction) {
    try {
      await setMfa.mutateAsync({ id: account.id, action });
      setAsking(null);
      showToast(a.mfaDone, 'success');
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  return (
    <div className="mt-4 border-t border-app-border-light pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-label text-app-text-4">{a.mfaTitle}</span>
        <Badge variant={mfaEnabled ? 'success' : mfaRequired ? 'warning' : 'default'}>{state}</Badge>
        {canSet &&
          !asking &&
          actions.map(([action, label]) => (
            <Button key={action} type="button" size="sm" variant="outline" onClick={() => setAsking(action)}>
              {label}
            </Button>
          ))}
      </div>
      {asking && (
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-body text-app-text-3">{question[asking]}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" isLoading={setMfa.isPending} onClick={() => void apply(asking)}>
              {actions.find(([action]) => action === asking)?.[1]}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAsking(null)}>
              {t.common.cancel}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function CreateAdminForm({
  catalogue,
  onDone,
}: {
  catalogue: Permission[];
  onDone: () => void;
}) {
  const { t } = useLocale();
  const create = useCreateAdmin();

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
  });
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof typeof form>(key: K, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <Card>
      <h2 className="mb-1 text-body font-semibold text-app-text">{t.access.newAdmin}</h2>
      <p className="mb-4 text-body text-app-text-3">{t.access.newAdminHint}</p>

      <form
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setError(null);
          try {
            await create.mutateAsync({ ...form, permissions });
            onDone();
          } catch (err) {
            setError(apiMessage(err, t.common.error));
          }
        }}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t.auth.firstName} htmlFor="admin-first">
            <Input
              id="admin-first"
              value={form.firstName}
              onChange={(e) => set('firstName', e.target.value)}
              required
            />
          </FormField>
          <FormField label={t.auth.lastName} htmlFor="admin-last">
            <Input
              id="admin-last"
              value={form.lastName}
              onChange={(e) => set('lastName', e.target.value)}
              required
            />
          </FormField>
          <FormField label={t.auth.email} htmlFor="admin-email">
            <Input
              id="admin-email"
              type="email"
              className="ltr text-start"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              required
            />
          </FormField>
          <FormField
            label={t.auth.password}
            htmlFor="admin-password"
            hint={t.auth.passwordHint}
          >
            <Input
              id="admin-password"
              type="password"
              autoComplete="new-password"
              className="ltr text-start"
              value={form.password}
              onChange={(e) => set('password', e.target.value)}
              required
            />
          </FormField>
        </div>

        <div>
          <p className="mb-2 text-label text-app-text-4">{t.access.modules}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {catalogue.map((permission) => (
              <label key={permission} className="flex items-center gap-2 text-body text-app-text">
                <input
                  type="checkbox"
                  className="size-4 rounded border-app-border-light accent-[var(--color-app-primary)]"
                  checked={permissions.includes(permission)}
                  onChange={(event) =>
                    setPermissions((prev) =>
                      event.target.checked
                        ? [...prev, permission]
                        : prev.filter((value) => value !== permission)
                    )
                  }
                />
                {moduleLabel(t, permission)}
              </label>
            ))}
          </div>
          {/* Granting nothing is a legitimate starting point, not a mistake. */}
          <p className="mt-2 text-label text-app-text-4">{t.access.noModulesNote}</p>
        </div>

        {error && (
          <p role="alert" className="text-body text-status-error">
            {error}
          </p>
        )}

        <Button type="submit" isLoading={create.isPending} className="w-fit">
          {t.access.createAdmin}
        </Button>
      </form>
    </Card>
  );
}
