import { useState } from 'react';
import { ShieldCheck, ShieldOff } from 'lucide-react';
import {
  useBeginMfaEnrolment,
  useConfirmMfaEnrolment,
  useDisableMfa,
  useMfaStatus,
  type MfaEnrolment,
} from '@/api/mfa';
import { apiMessage } from '@/lib/apiMessage';
import { useLocale } from '@/i18n/LocaleProvider';
import { useToast } from '@/contexts/ToastContext';
import { MfaSetupForm, RecoveryCodes } from './MfaSetup';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';

/**
 * Two-factor enrolment, on the profile page.
 *
 * Enrolment is two steps because the server insists: it hands out a secret,
 * then only switches MFA on once a code proves the authenticator actually took
 * it. Without that, anyone whose app silently failed to save the secret locks
 * themselves out.
 */
export function MfaSettings() {
  const { t } = useLocale();
  const { showToast } = useToast();
  const { data: status, isLoading } = useMfaStatus();

  const begin = useBeginMfaEnrolment();
  const confirm = useConfirmMfaEnrolment();
  const disable = useDisableMfa();

  const [enrolment, setEnrolment] = useState<MfaEnrolment | null>(null);
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <Card>
        <div className="flex justify-center py-8">
          <Spinner label={t.common.loading} />
        </div>
      </Card>
    );
  }

  // Shown once, immediately after enabling. The server stores only hashes, so
  // there is no second chance and the copy has to say so plainly.
  if (recoveryCodes) {
    return (
      <Card className="border-status-warning-border">
        <CardHeader>
          <CardTitle>{t.auth.mfaRecoveryTitle}</CardTitle>
          <CardDescription>{t.auth.mfaRecoveryBody}</CardDescription>
        </CardHeader>

        <RecoveryCodes codes={recoveryCodes} doneLabel={t.auth.mfaRecoveryStored} onDone={() => setRecoveryCodes(null)} />
      </Card>
    );
  }

  if (status?.enabled) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            {t.auth.mfaTitle}{' '}
            <Badge variant="success">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {t.auth.mfaOn}
            </Badge>
          </CardTitle>
          <CardDescription>{t.auth.mfaOnBody}</CardDescription>
        </CardHeader>

        {status.recoveryCodesLeft <= 2 && (
          <p className="mb-4 text-body text-status-warning">
            {t.auth.mfaRecoveryLow.replace('{count}', String(status.recoveryCodesLeft))}
          </p>
        )}

        {status.required ? (
          <p className="text-body text-app-text-3">{t.auth.mfaRequiredNote}</p>
        ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setError(null);
            try {
              await disable.mutateAsync(code);
              setCode('');
              showToast(t.auth.mfaDisabled, 'success');
            } catch (err) {
              setError(apiMessage(err, t.auth.mfaCodeWrong));
            }
          }}
        >
          {/* Turning it off needs a current code, not just this session —
              otherwise an unlocked laptop removes the control that exists for
              exactly that situation. */}
          <FormField label={t.auth.mfaDisableLabel} htmlFor="mfa-disable" error={error ?? undefined}>
            <Input
              id="mfa-disable"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="one-time-code"
              className="ltr text-start font-mono tracking-widest"
            />
          </FormField>
          <Button type="submit" variant="outline" isLoading={disable.isPending} className="w-fit">
            <ShieldOff className="size-4" />
            {t.auth.mfaDisable}
          </Button>
        </form>
        )}
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.auth.mfaTitle}</CardTitle>
        <CardDescription>{t.auth.mfaOffBody}</CardDescription>
      </CardHeader>

      {!enrolment ? (
        <Button
          type="button"
          isLoading={begin.isPending}
          className="w-fit"
          onClick={async () => {
            setError(null);
            try {
              setEnrolment(await begin.mutateAsync());
            } catch (err) {
              setError(apiMessage(err, t.common.error));
            }
          }}
        >
          <ShieldCheck className="size-4" />
          {t.auth.mfaEnable}
        </Button>
      ) : (
        <MfaSetupForm
          enrolment={enrolment}
          onConfirm={async (value) => {
            setRecoveryCodes(await confirm.mutateAsync(value));
            setEnrolment(null);
          }}
        />
      )}

      {error && !enrolment && (
        <p role="alert" className="mt-3 text-body text-status-error">
          {error}
        </p>
      )}
    </Card>
  );
}
