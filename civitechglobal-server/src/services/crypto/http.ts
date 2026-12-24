import { setTimeout as sleep } from 'node:timers/promises';

const TIMEOUT_MS = 10_000;

/** Services that refuse a caller without an account beyond about one question a second. */
const GAP_MS: Record<string, number> = { 'api.trongrid.io': 1_100, 'toncenter.com': 1_100 };
/** The API and the worker share an address, so a refusal can still happen. */
const TRIES = 3;

const nextTurn = new Map<string, number>();

async function waitForTurn(host: string): Promise<void> {
  const gap = GAP_MS[host];
  if (!gap) return;
  const now = Date.now();
  const at = Math.max(now, nextTurn.get(host) ?? 0);
  nextTurn.set(host, at + gap);
  if (at > now) await sleep(at - now);
}

/** One JSON answer, or a throw. The callers decide what a silent service means. */
export async function getJson<T>(url: string, body?: unknown): Promise<T> {
  const { host } = new URL(url);
  for (let attempt = 1; ; attempt += 1) {
    await waitForTurn(host);
    const response = await fetch(url, {
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
      headers: { accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return (await response.json()) as T;
    if (response.status !== 429 || !(host in GAP_MS) || attempt === TRIES) throw new Error(`${host} answered ${response.status}`);
  }
}

/** The first of several equal services that answers. */
export async function firstOf<T>(attempts: Array<() => Promise<T>>): Promise<T> {
  let last: unknown;
  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch (error) {
      last = error;
    }
  }
  throw last;
}
