import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import type { AttributionFields } from '../validators/attribution.schema.js';

/**
 * Attribution capture (W7) — "where did this lead come from".
 *
 * One Attribution row per intake, created in the same flow that creates the
 * request and linked to it by the matching unique FK. Anonymous-safe by
 * construction: it stores marketing tags, the referrer and a path — nothing
 * beyond what the request row already carries.
 *
 * Recording is deliberately non-fatal. A lead is revenue; its attribution is
 * a report. A database hiccup on the marketing row must never cost the lead,
 * so failures are logged and dropped.
 */

export interface AttributionInput extends AttributionFields {
  /** document.referrer, taken from the Referer header by the controller. */
  referrer?: string;
}

/** Which intake the row belongs to — exactly one of these, per the unique FKs. */
export type AttributionLink =
  | { insuranceRequestId: string }
  | { projectRequestId: string }
  | { consultationRequestId: string };

const MAX_REFERRER_LENGTH = 300;

/** True when there is anything worth a row: one tag, the referrer, or a path. */
export function hasAttribution(input: AttributionInput | undefined): input is AttributionInput {
  if (!input) return false;
  return [
    input.utmSource,
    input.utmMedium,
    input.utmCampaign,
    input.utmTerm,
    input.utmContent,
    input.referrer,
    input.landingPath,
  ].some((value) => typeof value === 'string' && value.trim() !== '');
}

export async function captureAttribution(
  input: AttributionInput | undefined,
  link: AttributionLink,
  userId?: string,
): Promise<void> {
  if (!hasAttribution(input)) return;

  const clean = (value: string | undefined, max: number) =>
    value && value.trim() !== '' ? value.trim().slice(0, max) : null;

  try {
    await prisma.attribution.create({
      data: {
        utmSource: clean(input.utmSource, 120),
        utmMedium: clean(input.utmMedium, 120),
        utmCampaign: clean(input.utmCampaign, 120),
        utmTerm: clean(input.utmTerm, 120),
        utmContent: clean(input.utmContent, 120),
        referrer: clean(input.referrer, MAX_REFERRER_LENGTH),
        landingPath: clean(input.landingPath, 300),
        userId: userId ?? null,
        ...link,
      },
    });
  } catch (error) {
    logger.error({ err: error, link }, 'Failed to record attribution');
  }
}
