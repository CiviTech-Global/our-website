import { useState, type FormEvent } from 'react';
import { useOwnPayees, useSaveOwnPayee, type OwnPayee } from '@/api/crypto';
import { useLocale } from '@/i18n/LocaleProvider';
import { useToast } from '@/contexts/ToastContext';
import { apiMessage } from '@/lib/apiMessage';
import { useDocumentTitle } from '@/lib/documentTitle';
import { PageHeader } from '@/components/app/PageHeader';
import { WalletFields } from '@/components/crypto';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';

/** Where a member, their companies, shops and expert profile are paid. */
export default function PayoutsPage() {
  const { t } = useLocale();
  const c = t.crypto;
  useDocumentTitle(c.payoutsTitle);
  const { data, isLoading, isError } = useOwnPayees();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={c.payoutsTitle} description={c.payoutsSubtitle} className="mb-0" />
      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner label={t.common.loading} />
        </div>
      )}
      {isError && <EmptyState title={t.errors.networkError} />}
      {data?.map((payee) => <PayeeForm key={`${payee.kind}:${payee.id}`} payee={payee} />)}
    </div>
  );
}

function PayeeForm({ payee }: { payee: OwnPayee }) {
  const { t } = useLocale();
  const c = t.crypto;
  const { showToast } = useToast();
  const save = useSaveOwnPayee();
  const [iban, setIban] = useState(payee.iban ?? '');
  const [wallets, setWallets] = useState(payee.wallets);
  const [password, setPassword] = useState('');
  const id = `${payee.kind}-${payee.id}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await save.mutateAsync({ kind: payee.kind, id: payee.id, iban: iban.trim(), wallets, password });
      setPassword('');
      showToast(c.saved, 'success');
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{payee.name}</CardTitle>
        <CardDescription>{c.kinds[payee.kind]}</CardDescription>
      </CardHeader>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <FormField label={c.iban} htmlFor={`${id}-iban`} className="md:max-w-md">
          <Input id={`${id}-iban`} className="ltr" maxLength={40} autoComplete="off" value={iban} onChange={(e) => setIban(e.target.value)} />
        </FormField>
        <WalletFields id={id} value={wallets} onChange={setWallets} />
        <PasswordRow id={id} value={password} onChange={setPassword} isLoading={save.isPending} />
      </form>
    </Card>
  );
}

function PasswordRow({ id, value, onChange, isLoading }: { id: string; value: string; onChange: (value: string) => void; isLoading: boolean }) {
  const { t } = useLocale();
  return (
    <div className="flex flex-wrap items-end gap-3">
      <FormField label={t.crypto.password} htmlFor={`${id}-password`} className="w-full sm:w-72">
        <Input
          id={`${id}-password`}
          type="password"
          required
          autoComplete="current-password"
          className="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </FormField>
      <Button type="submit" isLoading={isLoading}>
        {t.crypto.save}
      </Button>
    </div>
  );
}
