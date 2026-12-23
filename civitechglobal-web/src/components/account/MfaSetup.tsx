import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Copy } from 'lucide-react';
import type { MfaEnrolment } from '@/api/mfa';
import { apiMessage } from '@/lib/apiMessage';
import { useLocale } from '@/i18n/LocaleProvider';
import { useToast } from '@/contexts/ToastContext';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';

/**
 * The two halves of setting up two-factor sign-in, shared by the profile page
 * and by the sign-in of an account that must have it.
 *
 * The QR code is drawn here in the browser, so the secret goes to no outside
 * service. The typed key and the otpauth:// link stay beside it, for someone
 * enrolling on the phone that holds the authenticator, with nothing to scan.
 */

function useCopy() {
  const { t } = useLocale();
  const { showToast } = useToast();
  return async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(message, 'success');
    } catch {
      showToast(t.common.error, 'error');
    }
  };
}

export function MfaSetupForm({
  enrolment,
  onConfirm,
}: {
  enrolment: MfaEnrolment;
  /** Sends the code. A rejection is shown under the field. */
  onConfirm: (code: string) => Promise<void>;
}) {
  const { t } = useLocale();
  const copy = useCopy();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-body text-app-text-3">{t.auth.mfaStep1}</p>
        <div className="mt-3 w-fit rounded-lg bg-white p-3">
          <QRCodeSVG value={enrolment.otpauthUri} size={168} level="M" title={t.auth.mfaStep1} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <code className="ltr select-all break-all rounded bg-app-fill px-3 py-2 font-mono text-body tracking-wider text-app-text">
            {enrolment.secret}
          </code>
          <Button type="button" variant="ghost" onClick={() => void copy(enrolment.secret, t.auth.mfaSecretCopied)}>
            <Copy className="size-4" />
            {t.auth.mfaCopyKey}
          </Button>
        </div>
        <a
          href={enrolment.otpauthUri}
          className="mt-2 inline-block text-body font-medium text-app-primary hover:underline"
        >
          {t.auth.mfaOpenInApp}
        </a>
      </div>

      <form
        className="flex flex-col gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setError(null);
          setBusy(true);
          try {
            await onConfirm(code);
          } catch (err) {
            setError(apiMessage(err, t.auth.mfaCodeWrong));
          } finally {
            setBusy(false);
          }
        }}
      >
        <FormField label={t.auth.mfaStep2} htmlFor="mfa-confirm" error={error ?? undefined}>
          <Input
            id="mfa-confirm"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="one-time-code"
            inputMode="numeric"
            className="ltr text-start font-mono tracking-[0.4em]"
          />
        </FormField>
        <Button type="submit" isLoading={busy} className="w-fit">
          {t.auth.mfaConfirm}
        </Button>
      </form>
    </div>
  );
}

/** Shown once: the server keeps only hashes, so there is no second chance. */
export function RecoveryCodes({ codes, doneLabel, onDone }: { codes: string[]; doneLabel: string; onDone: () => void }) {
  const { t } = useLocale();
  const copy = useCopy();

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 rounded bg-app-fill p-4 sm:grid-cols-4">
        {codes.map((code) => (
          <li key={code} className="ltr text-center font-mono text-body tracking-wider text-app-text">
            {code}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => void copy(codes.join('\n'), t.auth.mfaRecoveryCopied)}>
          <Copy className="size-4" />
          {t.auth.mfaRecoveryCopy}
        </Button>
        <Button type="button" onClick={onDone}>
          {doneLabel}
        </Button>
      </div>
    </>
  );
}
