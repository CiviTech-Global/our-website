import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign, type KeyObject } from 'node:crypto';

/**
 * Web Push (RFC 8030), written out on node's own crypto.
 *
 * Each browser names the push service it listens to, so no account is needed
 * anywhere: the server proves who it is with its own key pair (VAPID, RFC
 * 8292), and the message is encrypted for the one browser (RFC 8291), so the
 * push service carries it without being able to read it.
 */

/** One browser's subscription, as PushSubscription.toJSON() gives it. */
export interface WebSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * The push services browsers use. The endpoint comes from the client and the
 * server posts to it, so anything else is refused: it would let a member
 * point our server at an address of their choosing.
 */
const SERVICES = [
  /^fcm\.googleapis\.com$/, // Chrome, Brave, Opera, Samsung Internet
  /^([\w-]+\.)*push\.services\.mozilla\.com$/, // Firefox
  /^([\w-]+\.)+notify\.windows\.com$/, // Edge
  /^([\w-]+\.)*push\.apple\.com$/, // Safari
];

export function isPushEndpoint(value: string): boolean {
  if (/\s/.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.port && !url.username && SERVICES.some((host) => host.test(url.hostname));
}

const b64 = (value: Buffer | string) => Buffer.from(value).toString('base64url');
const raw = (value: string) => Buffer.from(value, 'base64url');

/** A browser's keys: an uncompressed P-256 point, and a 16-byte secret. */
export function areBrowserKeys(p256dh: string, auth: string): boolean {
  const point = raw(p256dh);
  return point.length === 65 && point[0] === 4 && raw(auth).length === 16;
}

/** How a subscription is kept in one column; none of the parts holds a space. */
export const packSubscription = (s: WebSubscription) => `${s.endpoint} ${s.p256dh} ${s.auth}`;

export function unpackSubscription(token: string): WebSubscription {
  const [endpoint = '', p256dh = '', auth = ''] = token.split(' ');
  return { endpoint, p256dh, auth };
}

const hmac = (key: Buffer, ...parts: Array<Buffer | string>) => {
  const h = createHmac('sha256', key);
  for (const part of parts) h.update(part);
  return h.digest();
};

/** RFC 8291, one record. [fixed] exists for the RFC's own test vector. */
export function encryptFor(
  subscription: Pick<WebSubscription, 'p256dh' | 'auth'>,
  plaintext: string,
  fixed?: { privateKey: Buffer; salt: Buffer },
): Buffer {
  const browser = raw(subscription.p256dh);
  const ours = createECDH('prime256v1');
  if (fixed) ours.setPrivateKey(fixed.privateKey);
  else ours.generateKeys();
  const ourPublic = ours.getPublicKey();
  const salt = fixed?.salt ?? randomBytes(16);

  const one = Buffer.from([1]);
  const shared = hmac(raw(subscription.auth), ours.computeSecret(browser));
  const input = hmac(shared, 'WebPush: info\0', browser, ourPublic, one);
  const prk = hmac(salt, input);
  const key = hmac(prk, 'Content-Encoding: aes128gcm\0', one).subarray(0, 16);
  const nonce = hmac(prk, 'Content-Encoding: nonce\0', one).subarray(0, 12);

  const cipher = createCipheriv('aes-128-gcm', key, nonce);
  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096);
  return Buffer.concat([
    salt,
    recordSize,
    Buffer.from([ourPublic.length]),
    ourPublic,
    cipher.update(plaintext, 'utf8'),
    cipher.update(Buffer.from([2])), // the last record's delimiter
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  /** Where a push service can reach whoever runs this: a mailto: or https: address. */
  subject: string;
}

/** The private key, checked against the public one the browsers were given. */
export function vapidSigner(keys: VapidKeys): KeyObject {
  const pair = createECDH('prime256v1');
  pair.setPrivateKey(raw(keys.privateKey));
  const point = pair.getPublicKey();
  if (b64(point) !== keys.publicKey) throw new Error('VAPID_PUBLIC_KEY does not belong to VAPID_PRIVATE_KEY');
  return createPrivateKey({
    format: 'jwk',
    key: { kty: 'EC', crv: 'P-256', x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)), d: keys.privateKey },
  });
}

export function vapidHeader(endpoint: string, keys: VapidKeys, signer: KeyObject, now = Date.now()): string {
  const head = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = b64(
    JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: keys.subject }),
  );
  const signature = sign('sha256', Buffer.from(`${head}.${claims}`), { key: signer, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${claims}.${b64(signature)}, k=${keys.publicKey}`;
}
