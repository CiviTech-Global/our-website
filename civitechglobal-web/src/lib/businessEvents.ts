/**
 * The public event beacon (W7): a page view, a call, a click on a shop's page.
 *
 * Fire-and-forget by contract. The visitor did not ask for this request, so it
 * must never delay a navigation (sendBeacon / fetch keepalive outlive the
 * page), never surface an error (the endpoint answers 204 to everything
 * well-formed and the sender has no use for the answer), and never throw —
 * a counting pixel that can break the page it counts would cost more than the
 * count is worth. Every failure is swallowed on purpose.
 */

export type BusinessEventKind = 'VIEW' | 'CALL' | 'CLICK';

export interface BusinessEventSubject {
  /** What the event was about, e.g. 'product'. */
  type: string;
  id: string;
}

const BASE_URL: string = import.meta.env.VITE_API_URL ?? '/api';

export function reportBusinessEvent(
  businessId: string,
  kind: BusinessEventKind,
  subject?: BusinessEventSubject,
): void {
  try {
    if (!businessId) return;
    const body = JSON.stringify({
      businessId,
      kind,
      ...(subject ? { subjectType: subject.type, subjectId: subject.id } : {}),
    });
    const url = `${BASE_URL}/events`;

    // sendBeacon is the transport built for exactly this: the browser queues
    // it and delivers it even if the page is being torn down (a CALL beacon
    // fires as the tel: link takes the visitor out of the page).
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const queued = navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }));
      if (queued) return;
    }

    // keepalive is fetch's beacon mode: the request survives the page.
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'include',
    }).catch(() => {});
  } catch {
    // Never throws — see the note above.
  }
}
