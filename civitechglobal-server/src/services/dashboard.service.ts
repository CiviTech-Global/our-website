import { prisma } from '../config/database.js';
import { insuranceRequestRepository } from '../database/prisma/repositories/insurance-request.repository.js';
import { userRepository } from '../database/prisma/repositories/user.repository.js';

/**
 * What the admin landing page counts.
 *
 * It used to count users and insurance enquiries and nothing else, which made
 * the first screen of the admin area a report on the smallest part of the
 * business. Each intake now reports a total and, more usefully, how many of
 * those are still waiting on somebody here.
 */
/**
 * BigInt does not survive JSON.stringify; the recent-lead rows carry the W4
 * money columns, so the amounts cross as decimal strings — the same
 * convention every money field already uses on the wire.
 */
function serialize<T>(value: T): unknown {
  return JSON.parse(
    JSON.stringify(value, (_key, v: unknown) => (typeof v === 'bigint' ? v.toString() : v))
  );
}

export async function getAdminDashboard() {
  const [
    totalUsers,
    totalLeads,
    newLeads,
    contacted,
    inProgress,
    completed,
    cancelled,
    quoted,
    won,
    lost,
    recentLeads,
    totalProjects,
    openProjects,
    totalResumes,
    openResumes,
    totalMessages,
    unreadMessages,
  ] = await Promise.all([
    userRepository.count({ where: { deletedAt: null } }),
    insuranceRequestRepository.count(),
    insuranceRequestRepository.count({ where: { status: 'NEW' } }),
    insuranceRequestRepository.count({ where: { status: 'CONTACTED' } }),
    insuranceRequestRepository.count({ where: { status: 'IN_PROGRESS' } }),
    insuranceRequestRepository.count({ where: { status: 'COMPLETED' } }),
    insuranceRequestRepository.count({ where: { status: 'CANCELLED' } }),
    insuranceRequestRepository.count({ where: { status: 'QUOTED' } }),
    insuranceRequestRepository.count({ where: { status: 'WON' } }),
    insuranceRequestRepository.count({ where: { status: 'LOST' } }),
    insuranceRequestRepository.findManyWithRelations({ take: 5 }),

    prisma.projectRequest.count(),
    // "Open" means the ball is with us. PROPOSAL_SENT is excluded on purpose:
    // we are waiting on the client, so it is not work sitting in a queue here.
    prisma.projectRequest.count({
      where: { status: { in: ['SUBMITTED', 'IN_REVIEW', 'NEEDS_CLARIFICATION'] } },
    }),

    prisma.resumeSubmission.count(),
    prisma.resumeSubmission.count({ where: { status: { in: ['RECEIVED', 'IN_REVIEW'] } } }),

    prisma.contactMessage.count(),
    prisma.contactMessage.count({ where: { readAt: null } }),
  ]);

  return {
    totalUsers,
    totalLeads,
    intake: {
      projects: { total: totalProjects, open: openProjects },
      resumes: { total: totalResumes, open: openResumes },
      insurance: { total: totalLeads, open: newLeads },
      messages: { total: totalMessages, open: unreadMessages },
    },
    // Named keys, never enum ordinal: Postgres appended QUOTED/WON/LOST at
    // the END of the LeadStatus enum, after CANCELLED.
    leadsByStatus: {
      NEW: newLeads,
      CONTACTED: contacted,
      IN_PROGRESS: inProgress,
      COMPLETED: completed,
      CANCELLED: cancelled,
      QUOTED: quoted,
      WON: won,
      LOST: lost,
    },
    recentLeads: serialize(recentLeads),
  };
}
