import { prisma } from '../config/database.js';

/**
 * BusinessEvent recording (W7) — the raw material of the weekly merchant
 * report: one append-only row per thing a visitor did on a business's pages.
 *
 * The public route accepts only the kinds a visitor's browser can honestly
 * report (VIEW, CALL, CLICK). MESSAGE and ORDER are reserved for internal
 * producers — a message exists because messaging.service wrote one, an order
 * because checkout did — so a public endpoint accepting them would be a way
 * to forge the numbers merchants are shown.
 */

export type PublicEventKind = 'VIEW' | 'CALL' | 'CLICK';

export interface PublicEventInput {
  businessId: string;
  kind: PublicEventKind;
  subjectType?: string;
  subjectId?: string;
}

/**
 * Records the event, or silently drops it when the business does not exist.
 *
 * The drop is deliberate and invisible: the route answers 204 either way, so
 * the endpoint cannot be used to probe which business ids are real.
 */
export async function recordPublicEvent(input: PublicEventInput, actorUserId?: string): Promise<void> {
  const business = await prisma.business.findUnique({
    where: { id: input.businessId },
    select: { id: true },
  });
  if (!business) return;

  await prisma.businessEvent.create({
    data: {
      businessId: business.id,
      kind: input.kind,
      subjectType: input.subjectType ?? null,
      subjectId: input.subjectId ?? null,
      actorUserId: actorUserId ?? null,
    },
  });
}
