import { createHash } from 'node:crypto';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { pushProvider, type PushMessage } from './push/index.js';

/**
 * The phones and browsers an account's notifications reach.
 *
 * A device is registered after sign-in and on every start (which also keeps
 * lastSeenAt honest), and removed when it signs out or when every session of
 * the account ends. Registering it again under another account moves it: one
 * device, one member at a time.
 *
 * Two kinds, by `provider`:
 * - `webpush`: a browser. The token is its subscription, which the server
 *   sends to.
 * - `poll`: the Android app. The token is a secret the phone made up, and the
 *   phone asks with it (`checkNotices`). It is not the session's: a refresh
 *   token changes on every use, and a background job using it alongside the
 *   open app would look like a stolen one and sign the member out. It reads
 *   notices and nothing else, and only its hash is kept.
 */

/** More than anybody signs in on, few enough that a leak cannot fan out. */
const MAX_DEVICES_PER_USER = 10;

export interface DeviceInput {
  provider: 'poll' | 'webpush';
  token: string;
  platform: string;
  appVersion?: string;
  language?: string;
}

const stored = (provider: DeviceInput['provider'], token: string) =>
  provider === 'poll' ? createHash('sha256').update(token).digest('hex') : token;

export async function registerDevice(userId: string, input: DeviceInput): Promise<void> {
  const token = stored(input.provider, input.token);
  const fields = {
    userId,
    platform: input.platform,
    appVersion: input.appVersion ?? null,
    language: input.language ?? null,
    lastSeenAt: new Date(),
  };
  await prisma.pushDevice.upsert({
    where: { provider_token: { provider: input.provider, token } },
    create: { provider: input.provider, token, ...fields },
    update: fields,
  });

  // The oldest beyond the cap go: phones replaced or reinstalled long ago.
  const stale = await prisma.pushDevice.findMany({
    where: { userId },
    orderBy: { lastSeenAt: 'desc' },
    skip: MAX_DEVICES_PER_USER,
    select: { id: true },
  });
  if (stale.length > 0) {
    await prisma.pushDevice.deleteMany({ where: { id: { in: stale.map((device) => device.id) } } });
  }
}

/** This phone signs out. Scoped to the owner: a token is not proof of ownership. */
export async function unregisterDevice(userId: string, token: string): Promise<void> {
  await prisma.pushDevice.deleteMany({ where: { userId, provider: 'poll', token: stored('poll', token) } });
}

/** This browser stops. Known by its endpoint, which begins the stored token. */
export async function unregisterBrowser(userId: string, endpoint: string): Promise<void> {
  await prisma.pushDevice.deleteMany({
    where: { userId, provider: 'webpush', token: { startsWith: `${endpoint} ` } },
  });
}

/** At most this many at once: more than that is an inbox, not a notice. */
const MAX_NOTICES = 5;

export interface Notices {
  /** Sent back with the next question; what is newer than it is news. */
  cursor: string;
  items: Array<{ id: string; title: string; body: string; link: string | null }>;
}

/**
 * What a phone should show: this account's unread notices since [since]. Null
 * for a phone nobody is signed in on any more, which then stops asking.
 */
export async function checkNotices(token: string, since: Date | null): Promise<Notices | null> {
  const device = await prisma.pushDevice.findUnique({
    where: { provider_token: { provider: 'poll', token: stored('poll', token) } },
    select: { id: true, userId: true, user: { select: { deletedAt: true } } },
  });
  if (!device || device.user.deletedAt) return null;
  await prisma.pushDevice.updateMany({ where: { id: device.id }, data: { lastSeenAt: new Date() } });

  // The first question only sets the mark: what was there before the phone
  // signed in is in the inbox, not news.
  if (!since) return { cursor: new Date().toISOString(), items: [] };

  const rows = await prisma.notification.findMany({
    where: { userId: device.userId, readAt: null, createdAt: { gt: since } },
    orderBy: { createdAt: 'desc' },
    take: MAX_NOTICES,
    select: { id: true, title: true, body: true, link: true, createdAt: true },
  });
  return {
    cursor: (rows[0]?.createdAt ?? since).toISOString(),
    items: rows.reverse().map(({ createdAt: _, ...item }) => item),
  };
}

/** Every session of the account ended: no phone should keep receiving its notices. */
export async function forgetDevices(userId: string): Promise<void> {
  await prisma.pushDevice.deleteMany({ where: { userId } });
}

/** Sends [message] to the account's browsers; phones come and ask. */
export async function pushToUser(userId: string, message: PushMessage): Promise<void> {
  const provider = pushProvider();
  // Nothing to send through, so not even the lookup.
  if (provider.name === 'none') return;

  const devices = await prisma.pushDevice.findMany({
    // The console stands in for every provider, so development sees what
    // each registered device would have been sent.
    where: provider.name === 'console' ? { userId } : { userId, provider: provider.name },
    select: { token: true },
  });
  if (devices.length === 0) return;

  const gone = await provider.send(
    devices.map((device) => device.token),
    message,
  );
  if (gone.length > 0) {
    await prisma.pushDevice.deleteMany({ where: { provider: provider.name, token: { in: gone } } });
  }
}

/** Fire-and-forget, as notifySafely: a push never fails what caused it. */
export function pushSafely(userId: string, message: PushMessage): void {
  pushToUser(userId, message).catch((error) => {
    logger.warn({ err: error, userId }, 'Failed to send push notification');
  });
}
