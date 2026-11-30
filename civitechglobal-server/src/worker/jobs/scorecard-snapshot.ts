import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';
import { lastIsoWeekRange } from '../../utils/iso-week.js';
import { computeScorecard } from '../../services/scorecard.service.js';

/**
 * The weekly scorecard snapshot (W8).
 *
 * Runs Monday 00:05 Tehran (see worker/index.ts) over the ISO week that just
 * closed and freezes its numbers in ScorecardSnapshot, so history never
 * changes when data is corrected later — the scorecard screen serves the
 * snapshot for any week that has one (see services/scorecard.service.ts).
 *
 * Upsert by weekStart, not create: a re-run (a retry, a manual trigger, a
 * worker restarted across the cron slot) refreshes the same row instead of
 * failing on the unique index or writing a second one.
 */
export async function takeWeeklyScorecardSnapshot(now = new Date()): Promise<{ weekStart: Date }> {
  const { start, end } = lastIsoWeekRange(now);
  const numbers = await computeScorecard({ start, end }, now);
  const json = numbers as unknown as Prisma.InputJsonValue;

  await prisma.scorecardSnapshot.upsert({
    where: { weekStart: start },
    create: { weekStart: start, numbers: json },
    update: { numbers: json },
  });

  logger.info({ weekStart: start, weekEnd: end }, 'Weekly scorecard snapshot stored');
  return { weekStart: start };
}
