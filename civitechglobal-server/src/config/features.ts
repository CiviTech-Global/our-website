/**
 * Modules that are being built and are not ready to be seen.
 *
 * TradeMaster is the reason this exists. It is a whole marketplace — shops,
 * products, stock, orders — arriving one piece at a time into a site that is
 * already serving real customers, and a half-built shop front is worse than
 * no shop front. It stays reachable in development and invisible in
 * production until it is finished.
 *
 * The default is OFF, and that is the important part. A flag that defaults on
 * is not a gate, it is a comment: somebody forgets one environment variable
 * during a deploy and the unfinished thing is live. Turning TradeMaster on has
 * to be a deliberate act — setting FEATURE_TRADEMASTER=true — rather than the
 * absence of one.
 *
 * `development` gets it for free so nobody has to keep a local .env in sync
 * with a flag they always want set.
 */

/**
 * Reads `process.env` directly rather than going through `config/env.ts`.
 *
 * That module validates the whole environment and throws on anything missing,
 * which is right for the application and wrong for this: whether an unfinished
 * module is visible should not depend on an unrelated variable being present.
 * A gate that can fail to load is a gate that can fail open.
 */
function flag(key: string, enabledByDefaultOutsideProduction: boolean): boolean {
  const raw = process.env[key];
  if (raw !== undefined && raw.trim() !== '') {
    return raw.trim().toLowerCase() === 'true';
  }
  return enabledByDefaultOutsideProduction && process.env.NODE_ENV !== 'production';
}

export const features = {
  /**
   * The TradeMaster module: shops and the product catalogue.
   *
   * On in development and test, off in production unless explicitly set.
   */
  tradeMaster: flag('FEATURE_TRADEMASTER', true),

  /**
   * Buying things: the basket, checkout, orders and payment.
   *
   * The site-wide switch. With it on, nothing is for sale yet: each shop is a
   * showcase until its owner or the market desk lets customers order from it
   * (Business.acceptsOrders). With it off, no shop can take an order whatever
   * its own setting says.
   *
   * On in development and test, off in production unless explicitly set.
   */
  tradeMasterOrders: flag('FEATURE_TRADEMASTER_ORDERS', true),

  /**
   * The job board's second generation: fixed categories, richer postings,
   * company pages, saved jobs, alerts, matching and the hiring pipeline, with
   * applications going straight to the employer.
   *
   * The board itself is live; this gates only what is new on it, so the
   * production board keeps working exactly as it does until this is set.
   */
  jobsV2: flag('FEATURE_JOBS_V2', true),

  /**
   * The freelance side's second generation: fixed categories, fixed and
   * hourly projects with the details the leading boards ask for, invitations,
   * NDAs, saved projects and alerts, bids straight to the client, hourly
   * timesheets, and the service catalogue with its packages and orders.
   *
   * Like jobsV2 it gates only what is new, so the live board keeps working
   * exactly as it does until this is set.
   */
  projectsV2: flag('FEATURE_PROJECTS_V2', true),

  /**
   * The book market's second generation: a shared catalogue of books with
   * every seller's offer on one page, graded conditions, photos and delivery
   * options, and purchase requests with their own threads and reviews.
   *
   * Like the other second generations it gates only what is new; the live
   * noticeboard keeps working exactly as it does until this is set.
   */
  booksV2: flag('FEATURE_BOOKS_V2', true),
} as const;

export type FeatureName = keyof typeof features;
