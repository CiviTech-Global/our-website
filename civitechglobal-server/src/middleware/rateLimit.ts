import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import type { Request } from 'express';
import { redis } from '../config/redis.js';
import { env } from '../config/env.js';
import { verifyRefreshToken } from '../utils/jwt.js';

// Backed by the shared ioredis client (config/redis.ts) so limits are
// enforced consistently across every API process/instance, not just
// in-memory per process.
function createStore(prefix: string): RedisStore {
  return new RedisStore({
    // `call` is ioredis's raw-command-sending method, which is exactly the
    // shape rate-limit-redis expects for `sendCommand`.
    sendCommand: (...args: string[]) =>
      redis.call(args[0] as string, ...args.slice(1)) as Promise<import('rate-limit-redis').RedisReply>,
    prefix,
  });
}

const keyGenerator = (req: Request): string => req.user?.userId ?? ipKeyGenerator(req.ip ?? 'unknown');

const rateLimitMessage = { success: false, message: 'Too many attempts, please try again later.' };

// A Redis outage must not turn into a full API outage: every limiter here
// fails OPEN (passes the request through, unlimited) rather than 500ing,
// mirroring the bot's webhook rate limiter (see webhookRateLimit.ts). The
// shared Redis client (config/redis.ts) already logs connection errors, so
// an outage stays visible even though requests aren't blocked.

/** Brute-force protection for credential submission (login/register). */
export const credentialRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  skipSuccessfulRequests: true,
  message: rateLimitMessage,
  store: createStore('rl:cred:'),
  passOnStoreError: true,
});

/**
 * Password-reset and verification emails.
 *
 * Tight, because each request sends mail to somebody. Unthrottled it is a way
 * to use us to flood a third party's inbox, and `skipSuccessfulRequests` is
 * deliberately off for the same reason — a successful send is exactly the
 * thing being abused.
 */
export const accountEmailRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  message: rateLimitMessage,
  store: createStore('rl:acctmail:'),
  passOnStoreError: true,
});

/**
 * Browser error reports.
 *
 * Unauthenticated and write-only, so it needs a ceiling: one broken render in
 * a loop could otherwise post thousands of times from a single tab. Generous
 * enough that a genuinely broken page still tells us, tight enough that it
 * cannot be used to fill the log.
 */
export const clientErrorRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  message: rateLimitMessage,
  store: createStore('rl:clienterr:'),
  passOnStoreError: true,
});

/**
 * Whose refresh this is: the account, when the token proves it.
 *
 * Keyed by address alone, this bucket was shared by everyone behind one
 * address, and Iranian mobile carriers put thousands of phones behind each
 * public IPv4 address (carrier-grade NAT). Every app open refreshes a token,
 * so a busy carrier address would have run through 60 refreshes in minutes
 * and locked out every customer on it.
 *
 * Checking the signature costs one HMAC and no database. A token that fails
 * it (garbage, expired, forged) falls back to the address, so a flood of junk
 * from one place is still bounded where it comes from. The token is read from
 * wherever its client sends it: the cookie for a browser, the body for the
 * app (see auth.controller.ts).
 */
export function refreshKey(req: Request): string {
  const token: unknown = req.cookies?.refreshToken ?? req.body?.refreshToken;
  if (typeof token === 'string' && token) {
    try {
      return `user:${verifyRefreshToken(token).userId}`;
    } catch {
      // Not a token we issued: count it against the address below.
    }
  }
  return ipKeyGenerator(req.ip ?? 'unknown');
}

/** Token refresh is called on every app load; keep a higher bucket. */
export const refreshRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: refreshKey,
  message: rateLimitMessage,
  store: createStore('rl:refresh:'),
  passOnStoreError: true,
});

/**
 * One-time code requests.
 *
 * Every send costs real money and lands on someone's phone, so this is the one
 * limiter where being noisy matters more than being permissive: an unthrottled
 * endpoint here is both an SMS bill and a way to harass a phone number. The
 * per-number cooldown in otp.service is the other half — this bounds a single
 * source hitting many numbers, that bounds many sources hitting one number.
 */
export const otpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  message: { success: false, message: 'تعداد درخواست‌ها بیش از حد مجاز است. کمی بعد تلاش کنید.' },
  store: createStore('rl:otp:'),
  passOnStoreError: true,
});

/** Public, unauthenticated form submission. */
export const insuranceSubmitRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  message: { success: false, message: 'تعداد درخواست‌ها بیش از حد مجاز است. کمی بعد تلاش کنید.' },
  store: createStore('rl:insurance:'),
  passOnStoreError: true,
});

/**
 * Project enquiries. Tighter than the insurance limiter because each request
 * can carry 25 MB of attachments, so the cost of a flood is disk and CPU, not
 * just rows. This is the per-CALLER bound; the per-IDENTITY rules (three a day,
 * one hour apart) live in client-identity.service.ts and cover the case of one
 * person moving between addresses.
 */
export const projectSubmitRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  message: { success: false, message: 'تعداد درخواست‌ها بیش از حد مجاز است. کمی بعد تلاش کنید.' },
  store: createStore('rl:project:'),
  passOnStoreError: true,
});

/**
 * Answering a proposal (accept/decline) and reading a tracking code. Cheap
 * actions with no upload behind them, so they get their own budget rather than
 * sharing the submit limiter — a client who filed a brief this hour must still
 * be able to accept the proposal that came back.
 */
export const projectRespondRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  message: { success: false, message: 'تعداد درخواست‌ها بیش از حد مجاز است. کمی بعد تلاش کنید.' },
  store: createStore('rl:project-respond:'),
  passOnStoreError: true,
});

/**
 * Files sent from a payment page. No account behind it, only the link, and
 * each request may carry 25 MB.
 */
export const paymentUploadRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  message: { success: false, message: 'تعداد ارسال‌ها بیش از حد مجاز است. کمی بعد تلاش کنید.' },
  store: createStore('rl:pay-upload:'),
  passOnStoreError: true,
});

/**
 * The crypto payment page: choosing a coin, giving a transaction id. No
 * account behind it, and each may ask a public node a question.
 */
export const cryptoRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  message: { success: false, message: 'تعداد درخواست‌ها بیش از حد مجاز است. کمی بعد تلاش کنید.' },
  store: createStore('rl:crypto:'),
  passOnStoreError: true,
});

/** Changing where money goes, which checks a password each time. */
export const payoutRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  message: { success: false, message: 'تعداد تلاش‌ها بیش از حد مجاز است. کمی بعد تلاش کنید.' },
  store: createStore('rl:payout:'),
  passOnStoreError: true,
});

/**
 * The public event beacon (POST /events, W7).
 *
 * Higher-frequency than a form submission — every shop page view fires one —
 * so the window is short and the ceiling generous; but it is still an
 * unauthenticated write per call, and an unbounded one would let a script
 * invent a merchant's traffic wholesale. Two a second sustained is far above
 * what one browsing person produces.
 */
export const publicEventRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  message: rateLimitMessage,
  store: createStore('rl:events:'),
  passOnStoreError: true,
});

/**
 * Every API call. 300 per 15 minutes is ample for a person, but a developer's
 * browser and a screenshot script share 127.0.0.1, and hot reloads plus
 * StrictMode's double effects burn through it in minutes — so outside
 * production the ceiling is high enough never to get in the way.
 */
export const generalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isProduction ? 300 : 10_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  store: createStore('rl:general:'),
  passOnStoreError: true,
});

/**
 * Checkout.
 *
 * Tighter than it looks necessary, because a checkout is not a read: each one
 * takes stock out of a seller's inventory and holds it until the order is
 * cancelled. A flood does not cost us rows, it empties shops — every listing in
 * the basket shows "out of stock" to real buyers while the attacker's abandoned
 * orders sit there. Twenty an hour is far above what anybody shopping does and
 * far below what that costs.
 */
export const checkoutRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator,
  message: rateLimitMessage,
  store: createStore('rl:checkout:'),
  passOnStoreError: true,
});
