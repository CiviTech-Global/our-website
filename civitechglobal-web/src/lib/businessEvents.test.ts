import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportBusinessEvent } from './businessEvents';

/**
 * The beacon's contract is behavioural, not visual: it goes out without
 * blocking, and nothing it does can break the page that fired it.
 */

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('reportBusinessEvent', () => {
  it('prefers sendBeacon, with the event as a JSON blob', () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { sendBeacon });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    reportBusinessEvent('biz-1', 'VIEW');

    expect(sendBeacon).toHaveBeenCalledTimes(1);
    const [url, blob] = sendBeacon.mock.calls[0] as unknown as [string, Blob];
    expect(url).toContain('/events');
    expect(blob.type).toBe('application/json');
    // fetch is not needed when the beacon queue took it.
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('carries the subject when one is named', async () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { sendBeacon });

    reportBusinessEvent('biz-1', 'VIEW', { type: 'product', id: 'p-9' });

    const [, blob] = sendBeacon.mock.calls[0] as unknown as [string, Blob];
    const body = JSON.parse(await blob.text());
    expect(body).toEqual({ businessId: 'biz-1', kind: 'VIEW', subjectType: 'product', subjectId: 'p-9' });
  });

  it('falls back to fetch keepalive when sendBeacon refuses', () => {
    vi.stubGlobal('navigator', { sendBeacon: vi.fn(() => false) });
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal('fetch', fetchSpy);

    reportBusinessEvent('biz-1', 'CALL');

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);
  });

  it('does not throw when every transport fails', () => {
    vi.stubGlobal('navigator', {
      sendBeacon: vi.fn(() => {
        throw new Error('blocked');
      }),
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline'))),
    );

    expect(() => reportBusinessEvent('biz-1', 'CLICK')).not.toThrow();
  });

  it('does not throw when there is no transport at all', () => {
    vi.stubGlobal('navigator', {});
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        throw new TypeError('fetch is not a function');
      }),
    );

    expect(() => reportBusinessEvent('biz-1', 'VIEW')).not.toThrow();
  });

  it('sends nothing for an empty business id', () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { sendBeacon });

    reportBusinessEvent('', 'VIEW');

    expect(sendBeacon).not.toHaveBeenCalled();
  });
});
