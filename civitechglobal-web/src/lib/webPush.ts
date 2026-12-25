import { api } from '@/config/api';
import { localePrefix } from '@/i18n/localePath';
import type { Locale } from '@/i18n/locales';

/**
 * This browser's subscription to the member's notifications.
 *
 * The browser keeps the subscription, and the server keeps a copy to send to
 * (services/push there). Turned on by a press, never asked for on arrival; off
 * by the same button and on signing out, since the next person at this
 * computer must not read the last one's notices.
 */

export type WebPushState = 'unsupported' | 'blocked' | 'off' | 'on';

const supported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function current(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function webPushState(): Promise<WebPushState> {
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && (await current()) ? 'on' : 'off';
}

const bytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));

function madeWith(subscription: PushSubscription, key: string): boolean {
  const used = subscription.options.applicationServerKey;
  if (!used) return false;
  const [a, b] = [new Uint8Array(used), bytes(key)];
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

async function ask(registration: ServiceWorkerRegistration, key: string): Promise<PushSubscription> {
  const once = () => registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  try {
    return await once();
  } catch {
    // The browser's own first call to its push service often fails on a slow
    // line and works a moment later.
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return once();
  }
}

async function subscribe(key: string, locale: Locale): Promise<void> {
  await navigator.serviceWorker.register(`/push-sw.js?base=${encodeURIComponent(localePrefix(locale))}`, { scope: '/' });
  const registration = await navigator.serviceWorker.ready;
  const had = await registration.pushManager.getSubscription();
  // One made for a key the server no longer signs with would never be reached.
  const usable = had && madeWith(had, key) ? had : null;
  if (had && !usable) await had.unsubscribe();
  const { endpoint, keys } = (usable ?? (await ask(registration, key))).toJSON();
  await api.post('/push/browser', { endpoint, p256dh: keys?.p256dh, auth: keys?.auth, language: locale });
}

/** From a press only: browsers refuse the question otherwise. */
export async function turnOnWebPush(key: string, locale: Locale): Promise<WebPushState> {
  if ((await Notification.requestPermission()) === 'granted') await subscribe(key, locale);
  return webPushState();
}

export async function turnOffWebPush(): Promise<void> {
  if (!supported()) return;
  const subscription = await current();
  if (!subscription) return;
  // Here first: once the browser has dropped it, nothing sent to it arrives,
  // whether or not the server hears about it.
  await subscription.unsubscribe();
  await api.post('/push/browser/off', { endpoint: subscription.endpoint });
}

/** Signing out: never stopped by this, and never kept waiting more than a moment. */
export async function leaveWebPush(): Promise<void> {
  await Promise.race([turnOffWebPush().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))]);
}

/**
 * Tells the server about a subscription it may have forgotten (it drops them
 * all on a new password) or that belongs to an older key. Quiet: it never
 * asks for anything, and does nothing where notifications were not turned on.
 */
export async function refreshWebPush(key: string, locale: Locale): Promise<void> {
  if ((await webPushState()) === 'on') await subscribe(key, locale);
}
