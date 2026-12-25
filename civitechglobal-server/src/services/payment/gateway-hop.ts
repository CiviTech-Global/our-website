import type { Request } from 'express';
import { ZIBAL_START_URL } from './zibal.js';

/**
 * The app's way to the gateway, through a page of our own.
 *
 * Zibal checks that a buyer arrives from the website the gateway was opened
 * for, and reads that from the Referer header. The site's own pages send one.
 * The app opens the address straight in the phone's browser, which sends none,
 * so it is given this page's address instead and the page passes the buyer on.
 * No script: the API's Content-Security-Policy allows no inline ones.
 */

const siteOrigin = () => (process.env.APP_URL ?? 'http://localhost:5173').trim().replace(/\/+$/, '');

/** A started payment, with the address this client should open. */
export function forClient<T extends { redirectUrl: string | null }>(req: Pick<Request, 'get'>, started: T): T {
  if (req.get('x-client')?.trim().toLowerCase() !== 'mobile') return started;
  if (!started.redirectUrl?.startsWith(ZIBAL_START_URL)) return started;
  const trackId = started.redirectUrl.slice(ZIBAL_START_URL.length);
  return { ...started, redirectUrl: `${siteOrigin()}/api/payments/zibal/start/${trackId}` };
}

/** `trackId` is digits only: the route refuses anything else. Encoded all the same, as any value put into an address should be. */
export function hopPage(trackId: string): string {
  const target = `${ZIBAL_START_URL}${encodeURIComponent(trackId)}`;
  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0;url=${target}">
<title>انتقال به درگاه پرداخت</title>
</head>
<body style="font-family:Tahoma,sans-serif;text-align:center;padding:4rem 1rem;color-scheme:light dark">
<p>در حال انتقال به درگاه پرداخت…</p>
<p dir="ltr">Taking you to the payment page…</p>
<p><a href="${target}">ادامه / Continue</a></p>
</body>
</html>
`;
}
