import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router';
import { isApiError } from '@/config/api';
import { apiMessage } from '@/lib/apiMessage';
import { beginRequiredMfa, confirmRequiredMfa, type MfaEnrolment } from '@/api/mfa';
import { MfaSetupForm, RecoveryCodes } from '@/components/account/MfaSetup';
import { Spinner } from '@/components/ui/Spinner';
import { isMfaChallenge, needsMfaSetup, type AuthResponse } from '@/types/auth';
import { useLocale } from '@/i18n/LocaleProvider';
import { useDocumentTitle } from '@/lib/documentTitle';
import { resolveI18nKey } from '@/i18n/utils';
import { useAuth } from '@/contexts/AuthProvider';
import { useToast } from '@/contexts/ToastContext';
import { loginSchema, type LoginFormValues } from '@/lib/validation';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { FormField } from '@/components/ui/FormField';
import { AuthCard } from './AuthCard';

/**
 * Second step of sign-in, shown only when the account has MFA on.
 *
 * The password is already accepted at this point and no session exists yet, so
 * a wrong code costs an attempt rather than the whole sign-in — the server
 * keeps the challenge alive for five tries.
 */
function MfaStep({ challengeToken, onDone }: { challengeToken: string; onDone: () => void }) {
  const { t } = useLocale();
  const { verifyMfa } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // The whole view has just been replaced, so focus was left on a button that
  // no longer exists and has fallen back to <body>. Moving it to the one field
  // here is what a view change is supposed to do — the autoFocus attribute
  // would look the same and is the thing jsx-a11y warns about, because it also
  // fires on first page load where nothing has changed.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await verifyMfa(challengeToken, code);
      onDone();
    } catch (err) {
      setError(apiMessage(err, t.auth.mfaCodeWrong));
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title={t.auth.mfaTitle} subtitle={t.auth.mfaSubtitle}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FormField label={t.auth.mfaCode} htmlFor="mfa-code" hint={t.auth.mfaCodeHint}>
          <Input
            id="mfa-code"
            ref={inputRef}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="one-time-code"
            inputMode="numeric"
            className="ltr text-start font-mono tracking-[0.4em]"
          />
        </FormField>

        {error && (
          <p role="alert" className="text-sm text-brand-red-500">
            {error}
          </p>
        )}

        <Button type="submit" isLoading={busy} className="mt-2 w-full">
          {t.auth.mfaSubmit}
        </Button>
      </form>
    </AuthCard>
  );
}

/**
 * Setting up a second factor before the first session, because staff require
 * one on this account. The recovery codes are shown before going in: this is
 * the only time they can be.
 */
function MfaSetupStep({ setupToken, onDone }: { setupToken: string; onDone: () => void }) {
  const { t } = useLocale();
  const { adoptSession } = useAuth();
  const [enrolment, setEnrolment] = useState<MfaEnrolment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState<{ session: AuthResponse; codes: string[] } | null>(null);

  // Once per token: each call makes a new secret, and a second one would
  // replace the key already on screen.
  const begun = useRef<string | null>(null);
  useEffect(() => {
    if (begun.current === setupToken) return;
    begun.current = setupToken;
    beginRequiredMfa(setupToken).then(setEnrolment, (err: unknown) => setError(apiMessage(err, t.common.error)));
  }, [setupToken, t]);

  if (ready) {
    return (
      <AuthCard title={t.auth.mfaRecoveryTitle} subtitle={t.auth.mfaRecoveryBody}>
        <RecoveryCodes
          codes={ready.codes}
          doneLabel={t.auth.mfaContinue}
          onDone={() => {
            adoptSession(ready.session);
            onDone();
          }}
        />
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t.auth.mfaSetupTitle} subtitle={t.auth.mfaSetupSubtitle}>
      {error ? (
        <p role="alert" className="text-sm text-brand-red-500">
          {error}
        </p>
      ) : enrolment ? (
        <MfaSetupForm
          enrolment={enrolment}
          onConfirm={async (code) => {
            const { recoveryCodes, ...session } = await confirmRequiredMfa(setupToken, code);
            setReady({ session, codes: recoveryCodes });
          }}
        />
      ) : (
        <div className="flex justify-center py-8">
          <Spinner label={t.common.loading} />
        </div>
      )}
    </AuthCard>
  );
}

export default function LoginPage() {
  const { t } = useLocale();
  useDocumentTitle(t.nav.login);
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [setupToken, setSetupToken] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) });

  // The path and its query, so a sign-in started from a filtered page or a
  // "?new=1" link comes back to exactly that, not to its bare path.
  const fromLocation = (location.state as { from?: Location })?.from;
  const from = fromLocation?.pathname
    ? `${fromLocation.pathname}${fromLocation.search ?? ''}`
    : undefined;

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    try {
      const result = await login(values);

      if (isMfaChallenge(result)) {
        setChallengeToken(result.challengeToken);
        return;
      }
      if (needsMfaSetup(result)) {
        setSetupToken(result.setupToken);
        return;
      }

      const isAdmin = result.user.role === 'ADMIN' || result.user.role === 'SUPER_ADMIN';
      navigate(from ?? (isAdmin ? '/admin' : '/dashboard'), { replace: true });
    } catch (error) {
      const message = isApiError(error) && error.response?.status === 401 ? t.auth.loginError : t.common.error;
      setServerError(message);
      showToast(message, 'error');
    }
  }

  if (setupToken) {
    return <MfaSetupStep setupToken={setupToken} onDone={() => navigate(from ?? '/dashboard', { replace: true })} />;
  }

  if (challengeToken) {
    return (
      <MfaStep
        challengeToken={challengeToken}
        // The role is not known until the session exists, so this lands on the
        // user dashboard and ProtectedRoute redirects an admin onward.
        onDone={() => navigate(from ?? '/dashboard', { replace: true })}
      />
    );
  }

  return (
    <AuthCard title={t.auth.loginTitle} subtitle={t.auth.loginSubtitle}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        <FormField label={t.plans.loginIdentifier} htmlFor="email" error={resolveI18nKey(t, errors.email?.message)}>
          <Input id="email" type="text" dir="ltr" className="ltr text-start" autoComplete="username" invalid={!!errors.email} {...register('email')} />
        </FormField>
        <FormField label={t.auth.password} htmlFor="password" error={resolveI18nKey(t, errors.password?.message)}>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            invalid={!!errors.password}
            {...register('password')}
          />
        </FormField>

        {serverError && (
          <p role="alert" className="text-sm text-brand-red-500">
            {serverError}
          </p>
        )}

        <div className="text-end">
          <Link
            to="/forgot-password"
            className="text-sm font-medium text-accent-text hover:underline"
          >
            {t.auth.forgotLink}
          </Link>
        </div>

        <Button type="submit" isLoading={isSubmitting} className="mt-2 w-full">
          {t.auth.loginSubmit}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-text-secondary">
        {t.auth.noAccount}{' '}
        <Link to="/register" className="font-medium text-accent-text hover:underline">
          {t.auth.registerLink}
        </Link>
      </p>
    </AuthCard>
  );
}
