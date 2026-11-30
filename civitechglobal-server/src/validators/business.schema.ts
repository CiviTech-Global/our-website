import { z } from 'zod';

/**
 * The staff side of the shared Business record: team membership.
 *
 * The overview endpoint takes no body — the business id in the path is the
 * whole question — so only membership needs a schema here.
 */

export const addBusinessMemberSchema = z.object({
  userId: z.string().trim().min(1, 'کاربر الزامی است').max(40),
  role: z.enum(['OWNER', 'MANAGER', 'STAFF']).default('STAFF'),
});

export type AddBusinessMemberBody = z.infer<typeof addBusinessMemberSchema>;
