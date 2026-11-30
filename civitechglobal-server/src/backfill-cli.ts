import 'dotenv/config';
import { prisma } from './config/database.js';
import {
  applyMatches,
  applyMissingOwners,
  collectCandidates,
  collectMissingOwners,
  planBackfill,
} from './services/business-backfill.service.js';

/**
 * Backfill for the shared Business record, from a terminal.
 *
 *   npx tsx src/backfill-cli.ts orgs [--write]    free-text org names → Business links
 *   npx tsx src/backfill-cli.ts owners [--write]  an OWNER member row for every business
 *
 * Report-first: without --write nothing is written, and even with it the
 * ambiguous matches are skipped — a name two businesses share is a decision
 * for a person, not for a script. Review the dry-run output before writing.
 */

const [command, ...flags] = process.argv.slice(2);
const write = flags.includes('--write');

function report(lines: string[]): void {
  // Written to stdout rather than through the logger: this is a person at a
  // terminal waiting for an answer, not a service emitting events.
  for (const line of lines) process.stdout.write(`${line}\n`);
}

async function orgs(): Promise<void> {
  const [candidates, businesses] = await Promise.all([
    collectCandidates(),
    prisma.business.findMany({ select: { id: true, name: true } }),
  ]);
  const plan = planBackfill(candidates, businesses);

  const lines: string[] = [
    '',
    `Scanned ${candidates.length} unlinked row(s) with an organisation name against ${businesses.length} business(es).`,
    '',
    `Would link ${plan.matches.length}:`,
  ];

  const byBusiness = new Map<string, typeof plan.matches>();
  for (const match of plan.matches) {
    byBusiness.set(match.businessId, [...(byBusiness.get(match.businessId) ?? []), match]);
  }
  for (const [businessId, matches] of byBusiness) {
    lines.push(`  ${matches[0].businessName} (${businessId}) — ${matches.length} row(s)`);
    for (const match of matches) lines.push(`    ${match.module.padEnd(18)} ${match.label}  [«${match.orgName}»]`);
  }

  lines.push('', `Ambiguous, never written (${plan.ambiguous.length}):`);
  for (const item of plan.ambiguous) {
    lines.push(`  ${item.module.padEnd(18)} ${item.label}  «${item.orgName}» could be: ${item.businessIds.join(', ')}`);
  }

  lines.push('', `No business matched: ${plan.unmatched.length} row(s).`, '');

  if (write) {
    await applyMatches(plan.matches);
    lines.push(`Wrote ${plan.matches.length} link(s). Ambiguous rows were left alone.`, '');
  } else if (plan.matches.length > 0) {
    lines.push('Dry run — nothing written. Re-run with --write after reviewing the list above.', '');
  }

  report(lines);
}

async function owners(): Promise<void> {
  const missing = await collectMissingOwners();
  const lines = ['', `${missing.length} business(es) without an OWNER member row:`];
  for (const business of missing) lines.push(`  ${business.name} (${business.id}) — owner ${business.ownerId}`);

  if (write && missing.length > 0) {
    await applyMissingOwners(missing);
    lines.push('', `Created ${missing.length} OWNER row(s).`);
  } else if (missing.length > 0) {
    lines.push('', 'Dry run — nothing written. Re-run with --write to create them.');
  }
  lines.push('');
  report(lines);
}

async function main(): Promise<void> {
  switch (command) {
    case 'orgs':
      await orgs();
      break;
    case 'owners':
      await owners();
      break;
    default:
      report([
        '',
        'Usage: backfill-cli <orgs|owners> [--write]',
        '',
        '  orgs    link rows whose free-text organisation name matches one Business',
        '  owners  give every business an OWNER row in its team',
        '',
        'Both are dry runs unless --write is given; ambiguous matches never write.',
        '',
      ]);
      process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`\n${error instanceof Error ? error.message : String(error)}\n\n`);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
