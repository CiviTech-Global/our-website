import { prisma } from '../config/database.js';

/**
 * Backfill for the shared Business record: link rows that named their
 * organisation in free text to the Business that carries that name.
 *
 * Deliberately dumb matching: case- and whitespace-normalised exact match
 * (with the two Persian/Arabic letter pairs unified), nothing fuzzier. A
 * wrong link is worse than no link — the dry-run report exists so a human
 * reviews before any write, and ambiguity is always reported, never guessed.
 */

/** One row whose free-text organisation name might name a business. */
export interface BackfillCandidate {
  module: string;
  id: string;
  /** What a person reviewing the report calls this row. */
  label: string;
  orgName: string;
}

export interface NamedBusiness {
  id: string;
  name: string;
}

export interface BackfillMatch extends BackfillCandidate {
  businessId: string;
  businessName: string;
}

export interface BackfillAmbiguity extends BackfillCandidate {
  /** Every business the name could mean; the report lists them for a human. */
  businessIds: string[];
}

export interface BackfillPlan {
  matches: BackfillMatch[];
  ambiguous: BackfillAmbiguity[];
  unmatched: BackfillCandidate[];
}

/**
 * The comparison key for an organisation name.
 *
 * Case and repeated whitespace differ between forms without meaning anything;
 * so do the Arabic kaf/yeh a keyboard sometimes produces in Persian text.
 * Anything beyond that — «شرکت» prefixes, legal suffixes — is a judgement
 * call, and judgement calls belong to the human reading the report.
 */
export function normalizeOrgName(name: string): string {
  return name
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Which candidates link where, given the businesses that exist. Pure, so the tests need no database. */
export function planBackfill(candidates: BackfillCandidate[], businesses: NamedBusiness[]): BackfillPlan {
  const byName = new Map<string, NamedBusiness[]>();
  for (const business of businesses) {
    const key = normalizeOrgName(business.name);
    if (!key) continue;
    byName.set(key, [...(byName.get(key) ?? []), business]);
  }

  const plan: BackfillPlan = { matches: [], ambiguous: [], unmatched: [] };
  for (const candidate of candidates) {
    const named = byName.get(normalizeOrgName(candidate.orgName)) ?? [];
    if (named.length === 0) {
      plan.unmatched.push(candidate);
    } else if (named.length === 1) {
      plan.matches.push({ ...candidate, businessId: named[0].id, businessName: named[0].name });
    } else {
      plan.ambiguous.push({ ...candidate, businessIds: named.map((business) => business.id) });
    }
  }
  return plan;
}

/**
 * Every unlinked row that carries a free-text organisation name.
 *
 * Only the modules that actually have such a field: JobPost/FreelanceProject
 * (companyName), the two request intakes (organizationName), and Company
 * (name). ContactMessage and ConsultationRequest name people, not
 * organisations, and Service has no organisation field at all.
 */
export async function collectCandidates(): Promise<BackfillCandidate[]> {
  const unlinked = { businessId: null } as const;

  const [jobPosts, freelanceProjects, insuranceRequests, projectRequests, companies] = await Promise.all([
    prisma.jobPost.findMany({
      where: { ...unlinked, companyName: { not: null } },
      select: { id: true, code: true, title: true, companyName: true },
    }),
    prisma.freelanceProject.findMany({
      where: { ...unlinked, companyName: { not: null } },
      select: { id: true, code: true, title: true, companyName: true },
    }),
    prisma.insuranceRequest.findMany({
      where: { ...unlinked, organizationName: { not: null } },
      select: { id: true, trackingCode: true, organizationName: true },
    }),
    prisma.projectRequest.findMany({
      where: { ...unlinked, organizationName: { not: null } },
      select: { id: true, trackingCode: true, title: true, organizationName: true },
    }),
    prisma.company.findMany({
      where: unlinked,
      select: { id: true, slug: true, name: true },
    }),
  ]);

  return [
    ...jobPosts.map((row) => ({
      module: 'jobPost',
      id: row.id,
      label: `${row.code} «${row.title}»`,
      orgName: row.companyName!,
    })),
    ...freelanceProjects.map((row) => ({
      module: 'freelanceProject',
      id: row.id,
      label: `${row.code} «${row.title}»`,
      orgName: row.companyName!,
    })),
    ...insuranceRequests.map((row) => ({
      module: 'insuranceRequest',
      id: row.id,
      label: row.trackingCode,
      orgName: row.organizationName!,
    })),
    ...projectRequests.map((row) => ({
      module: 'projectRequest',
      id: row.id,
      label: `${row.trackingCode} «${row.title}»`,
      orgName: row.organizationName!,
    })),
    ...companies.map((row) => ({
      module: 'company',
      id: row.id,
      label: row.slug,
      orgName: row.name,
    })),
  ];
}

const MODULE_DELEGATES = {
  jobPost: () => prisma.jobPost,
  freelanceProject: () => prisma.freelanceProject,
  insuranceRequest: () => prisma.insuranceRequest,
  projectRequest: () => prisma.projectRequest,
  company: () => prisma.company,
} as const;

/** Applies a reviewed plan. Callers pass only `plan.matches` — ambiguity never writes. */
export async function applyMatches(matches: BackfillMatch[]): Promise<number> {
  for (const match of matches) {
    const delegate = MODULE_DELEGATES[match.module as keyof typeof MODULE_DELEGATES];
    if (!delegate) continue;
    // Still unlinked in the WHERE: a row linked by hand since the report was
    // collected keeps the human's choice.
    await (delegate() as { updateMany: (args: unknown) => Promise<unknown> }).updateMany({
      where: { id: match.id, businessId: null },
      data: { businessId: match.businessId },
    });
  }
  return matches.length;
}

/** Businesses whose owner has no OWNER member row yet. */
export async function collectMissingOwners() {
  const businesses = await prisma.business.findMany({
    select: { id: true, name: true, ownerId: true, members: { where: { role: 'OWNER' }, select: { id: true } } },
  });
  return businesses.filter((business) => business.members.length === 0);
}

export async function applyMissingOwners(missing: Awaited<ReturnType<typeof collectMissingOwners>>): Promise<number> {
  for (const business of missing) {
    await prisma.businessMember.upsert({
      where: { businessId_userId: { businessId: business.id, userId: business.ownerId } },
      update: { role: 'OWNER' },
      create: { businessId: business.id, userId: business.ownerId, role: 'OWNER' },
    });
  }
  return missing.length;
}
