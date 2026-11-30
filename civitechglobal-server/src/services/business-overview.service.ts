import type { BusinessMemberRole } from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * The shared Business record's staff side.
 *
 * One business's whole footprint on one screen — every module that can point
 * at a business, counted and with its five most recent rows — plus the team
 * that runs it (BusinessMember). The membership check at the bottom is the
 * same rule the public intakes use to decide whether a request may name a
 * business at all.
 */

/** How many recent rows each module shows on the overview. */
const RECENT = 5;

const memberInclude = {
  user: { select: { id: true, firstName: true, lastName: true, username: true, email: true } },
} as const;

/** The team, oldest member first. */
export async function listMembers(businessId: string) {
  const business = await prisma.business.findUnique({ where: { id: businessId }, select: { id: true } });
  if (!business) throw new AppError('کسب‌وکار پیدا نشد.', 404);

  return prisma.businessMember.findMany({
    where: { businessId },
    orderBy: { createdAt: 'asc' },
    include: memberInclude,
  });
}

/**
 * Puts somebody on the team, or changes the role they already hold.
 *
 * An upsert rather than a create-or-409: the desk's intent — "this person
 * should be a MANAGER here" — is the same sentence whether or not they were
 * already STAFF, and answering it with an error would just mean a second
 * call to say the same thing.
 */
export async function addMember(businessId: string, userId: string, role: BusinessMemberRole) {
  const business = await prisma.business.findUnique({ where: { id: businessId }, select: { id: true, ownerId: true } });
  if (!business) throw new AppError('کسب‌وکار پیدا نشد.', 404);

  const user = await prisma.user.findFirst({ where: { id: userId, deletedAt: null }, select: { id: true } });
  if (!user) throw new AppError('کاربر پیدا نشد.', 404);

  return prisma.businessMember.upsert({
    where: { businessId_userId: { businessId, userId } },
    update: { role },
    create: { businessId, userId, role },
    include: memberInclude,
  });
}

/** Takes somebody off the team. The owner's row is theirs to lose like anyone's. */
export async function removeMember(businessId: string, userId: string) {
  const member = await prisma.businessMember.findUnique({
    where: { businessId_userId: { businessId, userId } },
    select: { id: true },
  });
  if (!member) throw new AppError('این عضو در این کسب‌وکار نیست.', 404);

  await prisma.businessMember.delete({ where: { id: member.id } });
  return { ok: true };
}

/**
 * Everything one business touches, for the staff overview screen.
 *
 * Counts and five recent rows per module, not full lists — the module's own
 * queue is where a full list lives, and duplicating every queue here would
 * mean maintaining every queue twice. The overview answers "what does this
 * merchant's footprint look like", not "show me every row".
 */
export async function getBusinessOverview(businessId: string) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    include: {
      owner: { select: { id: true, firstName: true, lastName: true, username: true, email: true } },
      businessCategory: { select: { id: true, name: true, slug: true } },
    },
  });
  if (!business) throw new AppError('کسب‌وکار پیدا نشد.', 404);

  const [members, jobPosts, freelanceProjects, insuranceRequests, projectRequests, consultationRequests, services, contactMessages, companies] =
    await Promise.all([
      prisma.businessMember.findMany({
        where: { businessId },
        orderBy: { createdAt: 'asc' },
        include: memberInclude,
      }),
      moduleSlice(
        prisma.jobPost.count({ where: { businessId } }),
        prisma.jobPost.findMany({
          where: { businessId },
          orderBy: { createdAt: 'desc' },
          take: RECENT,
          select: { id: true, code: true, title: true, moderationStatus: true, state: true, createdAt: true },
        })
      ),
      moduleSlice(
        prisma.freelanceProject.count({ where: { businessId } }),
        prisma.freelanceProject.findMany({
          where: { businessId },
          orderBy: { createdAt: 'desc' },
          take: RECENT,
          select: { id: true, code: true, title: true, moderationStatus: true, state: true, createdAt: true },
        })
      ),
      moduleSlice(
        prisma.insuranceRequest.count({ where: { businessId } }),
        prisma.insuranceRequest.findMany({
          where: { businessId },
          orderBy: { createdAt: 'desc' },
          take: RECENT,
          select: { id: true, trackingCode: true, fullName: true, status: true, createdAt: true },
        })
      ),
      moduleSlice(
        prisma.projectRequest.count({ where: { businessId } }),
        prisma.projectRequest.findMany({
          where: { businessId },
          orderBy: { createdAt: 'desc' },
          take: RECENT,
          select: { id: true, trackingCode: true, title: true, status: true, createdAt: true },
        })
      ),
      moduleSlice(
        prisma.consultationRequest.count({ where: { businessId } }),
        prisma.consultationRequest.findMany({
          where: { businessId },
          orderBy: { createdAt: 'desc' },
          take: RECENT,
          select: { id: true, trackingCode: true, fullName: true, topic: true, status: true, createdAt: true },
        })
      ),
      moduleSlice(
        prisma.service.count({ where: { businessId } }),
        prisma.service.findMany({
          where: { businessId },
          orderBy: { createdAt: 'desc' },
          take: RECENT,
          select: { id: true, code: true, title: true, moderationStatus: true, state: true, createdAt: true },
        })
      ),
      moduleSlice(
        prisma.contactMessage.count({ where: { businessId } }),
        prisma.contactMessage.findMany({
          where: { businessId },
          orderBy: { createdAt: 'desc' },
          take: RECENT,
          select: { id: true, trackingCode: true, name: true, subject: true, status: true, createdAt: true },
        })
      ),
      moduleSlice(
        prisma.company.count({ where: { businessId } }),
        prisma.company.findMany({
          where: { businessId },
          orderBy: { createdAt: 'desc' },
          take: RECENT,
          select: { id: true, slug: true, name: true, hidden: true, createdAt: true },
        })
      ),
    ]);

  return {
    business,
    members,
    modules: {
      jobPosts,
      freelanceProjects,
      insuranceRequests,
      projectRequests,
      consultationRequests,
      services,
      contactMessages,
      companies,
    },
  };
}

async function moduleSlice<T>(count: Promise<number>, recent: Promise<T[]>) {
  const [total, items] = await Promise.all([count, recent]);
  return { count: total, recent: items };
}

/**
 * Whether an intake may attach itself to a business, and under which id.
 *
 * The rule for the public forms: a signed-in caller may name a business they
 * own or are a member of; naming anyone else's is refused rather than
 * silently dropped, because a lead quietly landing on a stranger's footprint
 * is worse than a form error. A guest's businessId is ignored outright —
 * anonymous intake works exactly as it always has, with or without the field.
 *
 * Returns the businessId to store, or null.
 */
export async function resolveIntakeBusinessId(
  userId: string | undefined,
  businessId: string | undefined | null
): Promise<string | null> {
  if (!businessId) return null;
  if (!userId) return null;

  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { id: true, ownerId: true },
  });
  if (!business) throw new AppError('کسب‌وکار یافت نشد.', 404);

  if (business.ownerId === userId) return business.id;

  const member = await prisma.businessMember.findUnique({
    where: { businessId_userId: { businessId: business.id, userId } },
    select: { id: true },
  });
  if (!member) throw new AppError('شما عضو این کسب‌وکار نیستید.', 403);

  return business.id;
}
