/**
 * ISO-week arithmetic in Tehran time, shared by everything that reports on
 * "last week": the merchant report (W7) and the scorecard (W8).
 *
 * Tehran is UTC+03:30 year-round (Iran abolished DST in 2022). A fixed offset
 * keeps the week arithmetic pure and testable; if DST ever returns, this is
 * the one constant to revisit.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;
export const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;

export interface WeekRange {
  /** Monday 00:00 Tehran, as a UTC instant. Inclusive. */
  start: Date;
  /** The next Monday 00:00 Tehran, as a UTC instant. Exclusive. */
  end: Date;
}

/**
 * The ISO week — Monday 00:00 to the next Monday 00:00, Tehran time — that
 * contains `date`.
 */
export function isoWeekRangeContaining(date: Date): WeekRange {
  const tehran = new Date(date.getTime() + TEHRAN_OFFSET_MS);
  // ISO day-of-week in Tehran: Monday = 0 … Sunday = 6.
  const isoDow = (tehran.getUTCDay() + 6) % 7;
  const mondayThisWeek = Date.UTC(tehran.getUTCFullYear(), tehran.getUTCMonth(), tehran.getUTCDate() - isoDow);
  const start = new Date(mondayThisWeek - TEHRAN_OFFSET_MS);
  return { start, end: new Date(start.getTime() + 7 * DAY_MS) };
}

/**
 * The last full ISO week strictly before `now`. A run at Monday 06:00 Tehran
 * therefore reports the week that ended six hours earlier, never the one just
 * starting.
 */
export function lastIsoWeekRange(now: Date): WeekRange {
  const thisWeek = isoWeekRangeContaining(now);
  return { start: new Date(thisWeek.start.getTime() - 7 * DAY_MS), end: thisWeek.start };
}
