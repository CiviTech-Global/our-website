import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { useWebPushKey } from '@/api/capabilities';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useToast } from '@/contexts/ToastContext';
import { useLocale } from '@/i18n/LocaleProvider';
import { turnOffWebPush, turnOnWebPush, webPushState, type WebPushState } from '@/lib/webPush';

/** Notifications outside the page, for this browser: on, off, or why not. */
export function BrowserPush() {
  const { t, locale } = useLocale();
  const { showToast } = useToast();
  const key = useWebPushKey();
  const [state, setState] = useState<WebPushState>('unsupported');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let left = false;
    webPushState().then(
      (now) => !left && setState(now),
      () => {},
    );
    return () => {
      left = true;
    };
  }, []);

  if (!key || state === 'unsupported') return null;

  const press = async () => {
    setBusy(true);
    try {
      if (state === 'on') {
        await turnOffWebPush();
        setState('off');
      } else {
        setState(await turnOnWebPush(key, locale));
      }
    } catch {
      setState(await webPushState());
      showToast(t.market.pushFailed, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <BellRing className="mt-0.5 size-5 shrink-0 text-app-icon" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-medium text-app-text">{t.market.pushTitle}</p>
          <p className="mt-0.5 text-body text-app-text-3" role="status">
            {state === 'blocked' ? t.market.pushBlocked : state === 'on' ? t.market.pushIsOn : t.market.pushHint}
          </p>
        </div>
      </div>
      {state !== 'blocked' && (
        <Button variant={state === 'on' ? 'outline' : 'primary'} isLoading={busy} onClick={press}>
          {state === 'on' ? t.market.pushTurnOff : t.market.pushTurnOn}
        </Button>
      )}
    </Card>
  );
}
