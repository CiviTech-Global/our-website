import { z } from 'zod';

/**
 * The UTM fields every public intake accepts (W7).
 *
 * Optional everywhere and ignored when absent: a visitor who arrived without
 * tags is still a valid visitor. The referrer is NOT here — the server reads
 * it from the Referer header, which the client cannot forget to send.
 * `landingPath` is the page the visitor first arrived on, which only the
 * client knows, so that one does travel in the body.
 */
export const attributionFieldsSchema = z.object({
  utmSource: z.string().trim().max(120).optional(),
  utmMedium: z.string().trim().max(120).optional(),
  utmCampaign: z.string().trim().max(120).optional(),
  utmTerm: z.string().trim().max(120).optional(),
  utmContent: z.string().trim().max(120).optional(),
  landingPath: z.string().trim().max(300).optional(),
});

export type AttributionFields = z.infer<typeof attributionFieldsSchema>;
