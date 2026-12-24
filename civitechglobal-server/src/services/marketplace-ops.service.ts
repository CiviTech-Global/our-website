import { notifySafely } from './notifications.service.js';
import type { Prisma } from '@prisma/client';
import { searchWhere } from './list-search.js';
import { toPage } from '../utils/page.js';
import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Marketplace operations outside the review flow, and the audit trail they
 * write. Featuring, deadline extensions and pauses are judgement calls a
 * super admin may delegate to an ops desk — each one lands in the audit log
 * with its actor, because "who promoted this listing?" is a question that
 * arrives long after the fact.
 */

// ---------------------------------------------------------------------------
// The audit trail
// ---------------------------------------------------------------------------

export interface AuditInput {
  action: string;
  targetType: 'job' | 'project' | 'user' | 'award' | 'enrollment' | 'payment';
  targetId: string;
  meta?: Prisma.InputJsonValue;
}

export async function audit(actorId: string, input: AuditInput): Promise<void> {
  await prisma.marketplaceAuditEntry.create({
    data: {
      actorId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      meta: input.meta,
    },
  });
}

export async function listAudit(query: {
  page: number;
  pageSize: number;
  action?: string;
  targetType?: string;
  search?: string;
}) {
  const where = {
    ...(query.action ? { action: query.action } : {}),
    ...(query.targetType ? { targetType: query.targetType } : {}),
    // The id of the thing acted on, because that is what somebody tracing an
    // incident has in front of them. The actor is a plain column rather than
    // a relation (see the schema note), so their name cannot be searched from
    // here without a join this table deliberately does not have.
    ...searchWhere(query.search, ['action', 'targetId', 'actorId']),
  };

  const [items, total] = await Promise.all([
    prisma.marketplaceAuditEntry.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.marketplaceAuditEntry.count({ where }),
  ]);

  // actorId is a plain column, not a relation (see the schema note), so the
  // actor names come in one bulk read.
  const actors = await prisma.user.findMany({
    where: { id: { in: [...new Set(items.map((entry) => entry.actorId))] } },
    select: { id: true, firstName: true, lastName: true, email: true },
  });
  const actorById = new Map(actors.map((actor) => [actor.id, actor]));

  return toPage(
    items.map((entry) => ({ ...entry, actor: actorById.get(entry.actorId) ?? null })),
    total,
    query.page,
    query.pageSize,
  );
}

// ---------------------------------------------------------------------------
// Featuring
// ---------------------------------------------------------------------------

/**
 * Staff-curated prominence — never paid, there is no monetization here. The
 * landing page and the boards both sort featured first, so this is a real
 * editorial act and it is audited like one.
 */
export async function setJobFeatured(staffId: string, jobId: string, featured: boolean) {
  const job = await prisma.jobPost.findUnique({ where: { id: jobId }, select: { id: true, title: true, authorId: true } });
  if (!job) throw new AppError('این آگهی پیدا نشد.', 404);

  await prisma.jobPost.update({
    where: { id: jobId },
    data: { featured, featuredAt: featured ? new Date() : null },
  });
  if (featured) {
    notifySafely(job.authorId, {
      type: 'listing.featured',
      title: 'آگهی شما ویژه شد',
      body: `«${job.title}» در صدر فهرست آگهی‌ها نمایش داده می‌شود.`,
      link: '/dashboard/jobs',
    });
  }
  await audit(staffId, {
    action: featured ? 'job.featured' : 'job.unfeatured',
    targetType: 'job',
    targetId: jobId,
    meta: { title: job.title },
  });

  return { id: jobId, featured };
}

export async function setProjectFeatured(staffId: string, projectId: string, featured: boolean) {
  const project = await prisma.freelanceProject.findUnique({
    where: { id: projectId },
    select: { id: true, title: true, authorId: true },
  });
  if (!project) throw new AppError('این پروژه پیدا نشد.', 404);

  await prisma.freelanceProject.update({
    where: { id: projectId },
    data: { featured, featuredAt: featured ? new Date() : null },
  });
  if (featured) {
    notifySafely(project.authorId, {
      type: 'listing.featured',
      title: 'پروژهٔ شما ویژه شد',
      body: `«${project.title}» در صدر فهرست پروژه‌ها نمایش داده می‌شود.`,
      link: '/dashboard/projects',
    });
  }
  await audit(staffId, {
    action: featured ? 'project.featured' : 'project.unfeatured',
    targetType: 'project',
    targetId: projectId,
    meta: { title: project.title },
  });

  return { id: projectId, featured };
}

// ---------------------------------------------------------------------------
// Deadlines
// ---------------------------------------------------------------------------

/** Extending a closing date keeps a live listing alive; it cannot be backdated. */
export async function extendJobDeadline(staffId: string, jobId: string, closesAt: Date) {
  const job = await prisma.jobPost.findUnique({ where: { id: jobId }, select: { id: true, title: true, authorId: true } });
  if (!job) throw new AppError('این آگهی پیدا نشد.', 404);
  if (closesAt.getTime() <= Date.now()) {
    throw new AppError('مهلت جدید باید در آینده باشد.', 400);
  }

  await prisma.jobPost.update({ where: { id: jobId }, data: { closesAt } });
  notifySafely(job.authorId, {
    type: 'listing.extended',
    title: 'مهلت آگهی شما تمدید شد',
    body: `مهلت «${job.title}» تمدید شد.`,
    link: '/dashboard/jobs',
  });
  await audit(staffId, {
    action: 'job.deadline_extended',
    targetType: 'job',
    targetId: jobId,
    meta: { title: job.title, closesAt: closesAt.toISOString() },
  });

  return { id: jobId, closesAt };
}

export async function extendProjectDeadline(staffId: string, projectId: string, closesAt: Date) {
  const project = await prisma.freelanceProject.findUnique({
    where: { id: projectId },
    select: { id: true, title: true, authorId: true },
  });
  if (!project) throw new AppError('این پروژه پیدا نشد.', 404);
  if (closesAt.getTime() <= Date.now()) {
    throw new AppError('مهلت جدید باید در آینده باشد.', 400);
  }

  await prisma.freelanceProject.update({ where: { id: projectId }, data: { closesAt } });
  notifySafely(project.authorId, {
    type: 'listing.extended',
    title: 'مهلت پروژهٔ شما تمدید شد',
    body: `مهلت «${project.title}» تمدید شد.`,
    link: '/dashboard/projects',
  });
  await audit(staffId, {
    action: 'project.deadline_extended',
    targetType: 'project',
    targetId: projectId,
    meta: { title: project.title, closesAt: closesAt.toISOString() },
  });

  return { id: projectId, closesAt };
}

// ---------------------------------------------------------------------------
// Pausing accounts
// ---------------------------------------------------------------------------

/**
 * The circuit breaker. A paused account cannot post, apply, bid or message,
 * and their public profile disappears; existing listings stay readable.
 * Unpausing clears the reason with the flag — a stale reason reads as an
 * accusation.
 */
export async function setUserPaused(
  staffId: string,
  userId: string,
  paused: boolean,
  reason?: string,
) {
  const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
  if (!target) throw new AppError('این کاربر پیدا نشد.', 404);
  if (paused && !reason?.trim()) {
    throw new AppError('برای محدود کردن دسترسی، باید دلیل بنویسید.', 400);
  }

  await prisma.user.update({
    where: { id: userId },
    data: paused
      ? { marketplacePaused: true, pausedAt: new Date(), pausedReason: reason!.trim() }
      : { marketplacePaused: false, pausedAt: null, pausedReason: null },
  });
  await audit(staffId, {
    action: paused ? 'user.paused' : 'user.unpaused',
    targetType: 'user',
    targetId: userId,
    meta: { email: target.email, reason: paused ? reason!.trim() : undefined },
  });
  notifySafely(userId, {
    type: paused ? 'account.paused' : 'account.unpaused',
    title: paused ? 'دسترسی شما به بازارگاه محدود شد' : 'دسترسی شما به بازارگاه برقرار شد',
    body: paused
      ? `دلیل: ${reason!.trim().slice(0, 200)} — برای پیگیری با پشتیبانی تماس بگیرید.`
      : 'می‌توانید دوباره آگهی ثبت کنید، درخواست بدهید و پیام بفرستید.',
    link: '/dashboard',
  });

  return { id: userId, marketplacePaused: paused };
}
