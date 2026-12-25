import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { encryptFor, isPushEndpoint, unpackSubscription, vapidHeader, vapidSigner, type VapidKeys } from './webpush.js';

/**
 * Push delivery, behind one interface.
 *
 * Every in-app notification the server writes can also reach the member
 * outside the page, by two roads:
 *
 * - A browser is sent a Web Push, encrypted for it, through the push service
 *   the browser itself chose (`webpush.ts`). No account with anybody.
 * - The Android app is not sent anything. It asks this server every quarter
 *   of an hour (`checkNotices` in push-devices.service.ts), because the ways
 *   of waking a phone from outside all end at Google's FCM, the Iranian
 *   resellers' included: it refuses many addresses here, is missing from
 *   some phones, and goes quiet whenever international traffic is cut.
 *   Pushe, chosen first, went out of service.
 *
 * Push is a convenience on top of the notification row, which is the record.
 * A push that never arrives only means a later notice, never lost information.
 */
export interface PushMessage {
  title: string;
  body: string;
  /** A route inside the app (the notification's link), opened on tap. */
  link?: string;
}

export interface PushProvider {
  /** The provider a device's token belongs to, as it was registered. */
  readonly name: string;
  /**
   * Sends [message] to each device token, and gives back the tokens that no
   * longer exist, to be forgotten. Throws when a delivery failed otherwise,
   * after trying them all.
   */
  send(tokens: string[], message: PushMessage): Promise<string[]>;
}

/**
 * Nothing is sent: the setting without keys. The app's phones still ask for
 * their notices; browsers are not offered a subscription.
 */
class NoPushProvider implements PushProvider {
  readonly name = 'none';

  async send(): Promise<string[]> {
    return [];
  }
}

/** Development: what would have been sent, in the log. Refused in production. */
class ConsolePushProvider implements PushProvider {
  readonly name = 'console';

  async send(tokens: string[], message: PushMessage): Promise<string[]> {
    logger.info({ devices: tokens.length, message }, '[console push] notification');
    return [];
  }
}

/** How long a push service keeps trying a browser that is closed. */
const TTL_SECONDS = 24 * 60 * 60;
/** Push services promise to carry 4 KB; the text is far shorter, and cut well before. */
const MAX_BODY_CHARS = 600;

class WebPushProvider implements PushProvider {
  readonly name = 'webpush';
  private readonly signer;

  constructor(private readonly keys: VapidKeys) {
    this.signer = vapidSigner(keys);
  }

  async send(tokens: string[], message: PushMessage): Promise<string[]> {
    const body = message.body.length > MAX_BODY_CHARS ? `${message.body.slice(0, MAX_BODY_CHARS)}…` : message.body;
    const payload = JSON.stringify({ title: message.title.slice(0, 200), body, link: message.link });

    const results = await Promise.allSettled(tokens.map((token) => this.sendOne(token, payload)));
    const failed = results.find((result) => result.status === 'rejected');
    const gone = tokens.filter((_, i) => {
      const result = results[i]!;
      return result.status === 'fulfilled' && result.value === 'gone';
    });
    // One browser's refusal must not keep another's dead subscription alive.
    if (failed && gone.length === 0) throw failed.reason;
    if (failed) logger.warn({ err: failed.reason }, 'A web push was not delivered');
    return gone;
  }

  private async sendOne(token: string, payload: string): Promise<'sent' | 'gone'> {
    const subscription = unpackSubscription(token);
    if (!isPushEndpoint(subscription.endpoint)) return 'gone';
    const response = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        Authorization: vapidHeader(subscription.endpoint, this.keys, this.signer),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(TTL_SECONDS),
      },
      body: new Uint8Array(encryptFor(subscription, payload)),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    await response.body?.cancel();
    // The browser unsubscribed, or its profile is gone.
    if (response.status === 404 || response.status === 410) return 'gone';
    if (!response.ok) throw new Error(`${new URL(subscription.endpoint).hostname} responded ${response.status}`);
    return 'sent';
  }
}

function build(): PushProvider {
  const name = env.PUSH_PROVIDER.toLowerCase();

  if (name === 'none') return new NoPushProvider();

  if (name === 'console') {
    if (env.isProduction) {
      // Logging every member's notifications instead of sending them would
      // look like a working system, and put their contents in the logs.
      throw new Error('FATAL: PUSH_PROVIDER=console is not permitted in production. Use none or webpush.');
    }
    return new ConsolePushProvider();
  }

  if (name === 'webpush') {
    if (!env.VAPID_PUBLIC_KEY) throw new Error('VAPID_PUBLIC_KEY is required when PUSH_PROVIDER=webpush');
    if (!env.VAPID_PRIVATE_KEY) throw new Error('VAPID_PRIVATE_KEY is required when PUSH_PROVIDER=webpush');
    return new WebPushProvider({
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
      subject: env.APP_URL,
    });
  }

  throw new Error(`Unknown PUSH_PROVIDER "${env.PUSH_PROVIDER}" (expected: none, console, webpush)`);
}

let provider: PushProvider | undefined;

/** Lazily built so importing this module never throws at load time. */
export function pushProvider(): PushProvider {
  provider ??= build();
  return provider;
}

/**
 * The key a browser subscribes with, or null while no browser can be reached,
 * so the site does not offer what would never arrive.
 */
export function webPushKey(): string | null {
  return pushProvider().name === 'webpush' ? env.VAPID_PUBLIC_KEY : null;
}

/** For tests: forget the built provider so the next call reads env again. */
export function resetPushProviderForTests(): void {
  provider = undefined;
}
