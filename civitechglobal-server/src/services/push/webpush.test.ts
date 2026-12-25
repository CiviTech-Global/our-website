import { createDecipheriv, createECDH, createHmac, createPublicKey, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { areBrowserKeys, encryptFor, isPushEndpoint, vapidHeader, vapidSigner } from './webpush.js';

const raw = (value: string) => Buffer.from(value, 'base64url');

/** RFC 8291, section 5 and appendix A. */
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  privateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  message:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml' +
    'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT' +
    'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

describe('the encryption', () => {
  it("makes the RFC's own example, byte for byte", () => {
    const made = encryptFor(RFC, RFC.plaintext, { privateKey: raw(RFC.privateKey), salt: raw(RFC.salt) });
    expect(made.toString('base64url')).toBe(RFC.message);
  });

  it('can be read by the browser it was made for, with fresh keys each time', () => {
    const browser = createECDH('prime256v1');
    const p256dh = browser.generateKeys().toString('base64url');
    const text = 'درخواست تازه‌ای برای آگهی شما رسید';
    const message = encryptFor({ p256dh, auth: RFC.auth }, text);
    expect(message).not.toEqual(encryptFor({ p256dh, auth: RFC.auth }, text));

    const hmac = (key: Buffer, data: Buffer) => createHmac('sha256', key).update(data).digest();
    const [salt, server, sealed] = [message.subarray(0, 16), message.subarray(21, 86), message.subarray(86)];
    const info = Buffer.concat([Buffer.from('WebPush: info\0'), raw(p256dh), server, Buffer.from([1])]);
    const prk = hmac(salt, hmac(hmac(raw(RFC.auth), browser.computeSecret(server)), info));
    const key = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16);
    const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12);
    const open = createDecipheriv('aes-128-gcm', key, nonce).setAuthTag(sealed.subarray(-16));
    const plain = Buffer.concat([open.update(sealed.subarray(0, -16)), open.final()]);
    expect(plain.subarray(0, -1).toString()).toBe(text);
    expect(plain.at(-1)).toBe(2);
  });
});

describe('the signature', () => {
  const keys = {
    publicKey: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    privateKey: RFC.privateKey,
    subject: 'https://site.test',
  };

  it('names the push service, the sender and an expiry under a day, and verifies', () => {
    const now = Date.UTC(2026, 11, 25);
    const header = vapidHeader('https://fcm.googleapis.com/fcm/send/abc', keys, vapidSigner(keys), now);
    const [, head, claims, signature] = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=/.exec(header)!;
    expect(header.endsWith(keys.publicKey)).toBe(true);
    expect(JSON.parse(raw(claims!).toString())).toEqual({
      aud: 'https://fcm.googleapis.com',
      exp: now / 1000 + 12 * 3600,
      sub: 'https://site.test',
    });
    const point = raw(keys.publicKey);
    const key = createPublicKey({
      format: 'jwk',
      key: { kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') },
    });
    expect(verify('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }, raw(signature!))).toBe(true);
  });

  it('refuses a pair that does not belong together', () => {
    expect(() => vapidSigner({ ...keys, publicKey: RFC.p256dh })).toThrow(/does not belong/);
  });
});

describe('what may be subscribed', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc:def',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-by3p.notify.windows.com/w/?token=abc',
    'https://web.push.apple.com/abc',
  ])('accepts the push service %s', (endpoint) => expect(isPushEndpoint(endpoint)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com.evil.test/x',
    'https://evil.test/fcm.googleapis.com',
    'https://evilnotify.windows.com/x',
    'https://user@fcm.googleapis.com/x',
    'https://fcm.googleapis.com:8443/x',
    'https://127.0.0.1/x',
    'https://api:5000/x',
    'https://fcm.googleapis.com/a b',
    'nonsense',
  ])('refuses %s', (endpoint) => expect(isPushEndpoint(endpoint)).toBe(false));

  it('wants a real point and a real secret', () => {
    expect(areBrowserKeys(RFC.p256dh, RFC.auth)).toBe(true);
    expect(areBrowserKeys('AAAA', RFC.auth)).toBe(false);
    expect(areBrowserKeys(RFC.p256dh, 'AAAA')).toBe(false);
  });
});
