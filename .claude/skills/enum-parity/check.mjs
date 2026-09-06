#!/usr/bin/env node
/**
 * Compares every hand-declared client enum against the generated OpenAPI
 * contract, which is the only source of truth for what the server accepts.
 *
 * Exits 1 on NEW drift. Pairs listed in known-drift.json are reported but
 * tolerated, so a red run always means something you just broke. Pass --strict
 * to fail on those too.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const CONTRACT = resolve(ROOT, 'apps/api/openapi.generated.json');
const MOBILE = resolve(ROOT, 'apps/mobile/src');

/**
 * One row per client declaration that mirrors a server enum.
 *
 *   symbol     - the client identifier, as written
 *   file       - relative to apps/mobile/src
 *   schema     - schema name in openapi.generated.json
 *   property   - property on that schema carrying the enum
 *   subsetOk   - client deliberately offers fewer options than the server
 *                accepts (e.g. you never invite a SUPER_ADMIN)
 *
 * Adding a client enum without adding it here is the failure mode this file
 * exists to prevent, so `npm test` in apps/mobile also runs the sweep below.
 */
const PAIRS = [
  { symbol: 'REQUEST_STATUS',     file: 'features/requests/types.ts',      schema: 'MaintenanceRequest',    property: 'status' },
  { symbol: 'PRIORITIES',         file: 'features/requests/types.ts',      schema: 'CreateRequestDto',      property: 'priority' },
  { symbol: 'CATEGORIES',         file: 'features/requests/types.ts',      schema: 'CreateRequestDto',      property: 'category' },
  { symbol: 'PROPOSAL_STATUS',    file: 'features/requests/types.ts',      schema: 'ScheduleProposal',      property: 'status' },
  { symbol: 'ANNOUNCEMENT_TYPES', file: 'features/announcements/types.ts', schema: 'CreateAnnouncementDto', property: 'type' },
  { symbol: 'InvitationRole',     file: 'features/invitations/types.ts',   schema: 'CreateInvitationDto',   property: 'role', subsetOk: true },
  { symbol: 'DevicePlatform',     file: 'features/devices/api.ts',         schema: 'RegisterDeviceDto',     property: 'platform' },
  { symbol: 'EXPENSE_CATEGORIES', file: 'features/expenses/types.ts',      schema: 'CreateExpenseDto',      property: 'category' },
];

function contractEnum({ schema, property }) {
  const doc = JSON.parse(readFileSync(CONTRACT, 'utf8'));
  const prop = doc.components?.schemas?.[schema]?.properties?.[property];
  if (!prop) return { error: `${schema}.${property} is not in the contract` };
  const values = prop.enum ?? prop.items?.enum;
  if (!values) return { error: `${schema}.${property} carries no enum block` };
  return { values };
}

/** Handles both `export const X = [...] as const` and `type X = 'a' | 'b'`. */
function clientEnum({ symbol, file }) {
  let src;
  try {
    src = readFileSync(resolve(MOBILE, file), 'utf8');
  } catch {
    return { error: `${file} does not exist` };
  }
  const asConst = new RegExp(`const\\s+${symbol}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as const`).exec(src);
  const union = new RegExp(`type\\s+${symbol}\\s*=\\s*([^;]+);`).exec(src);
  const body = asConst?.[1] ?? union?.[1];
  if (body === undefined) return { error: `${symbol} not found in ${file}` };
  // A re-export (`export { A as B } from ...`) resolves to its source instead.
  const reexport = new RegExp(`export\\s*\\{\\s*(\\w+)\\s+as\\s+${symbol}\\s*\\}\\s*from\\s*'([^']+)'`).exec(src);
  if (reexport && !asConst && !union) {
    return clientEnum({ symbol: reexport[1], file: reexport[2].replace('@/', '') + '.ts' });
  }
  // `type X = (typeof X_VALUES)[number]` — the dominant idiom here. Follow the
  // indirection to the const array that actually holds the values.
  const indirect = /\(\s*typeof\s+(\w+)\s*\)\s*\[\s*number\s*\]/.exec(body);
  if (indirect) return clientEnum({ symbol: indirect[1], file });

  const values = [...body.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  if (!values.length) return { error: `${symbol} in ${file} parsed to zero values` };
  return { values };
}

const KNOWN = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'known-drift.json'), 'utf8')).known;
const strict = process.argv.includes('--strict');

const errors = [];
const known = [];
const notes = [];
const clean = new Set();

for (const pair of PAIRS) {
  const key = `${pair.symbol}:${pair.schema}.${pair.property}`;
  const entry = KNOWN.find((k) => k.pair === key);
  const label = `${pair.symbol} (${pair.file}) vs ${pair.schema}.${pair.property}`;

  // A re-export needs the source file resolved before parsing.
  let client = clientEnum(pair);
  if (client.error?.includes('not found')) {
    const src = readFileSync(resolve(MOBILE, pair.file), 'utf8');
    const re = new RegExp(`export\\s*\\{\\s*(\\w+)\\s+as\\s+${pair.symbol}\\s*\\}\\s*from\\s*'@/([^']+)'`).exec(src);
    if (re) client = clientEnum({ symbol: re[1], file: `${re[2]}.ts` });
  }

  const server = contractEnum(pair);
  if (client.error || server.error) {
    errors.push(`${label}\n    map is stale: ${client.error ?? server.error}`);
    continue;
  }

  const extra = client.values.filter((v) => !server.values.includes(v));
  const missing = server.values.filter((v) => !client.values.includes(v));

  const bucket = entry && !strict ? known : errors;

  if (extra.length) {
    bucket.push(
      `${label}\n    client sends ${extra.map((v) => `'${v}'`).join(', ')}, ` +
        `which the server rejects with a 400\n    server accepts: ${server.values.join(', ')}`,
    );
  }
  if (missing.length && !pair.subsetOk) {
    bucket.push(`${label}\n    client cannot express ${missing.map((v) => `'${v}'`).join(', ')} — unreachable server states`);
  } else if (missing.length && !entry) {
    notes.push(`${label}\n    subset by design, omits ${missing.join(', ')}`);
  }
  if (!extra.length && (!missing.length || pair.subsetOk)) {
    clean.add(key);
    // Order only means anything when both sides hold the same set.
    if (!missing.length && client.values.join() !== server.values.join()) {
      notes.push(`${label}\n    same values, different order (client: ${client.values.join(', ')})`);
    }
  }
}

// A fixed pair still listed as known-drift makes the baseline a lie.
for (const k of KNOWN) {
  if (clean.has(k.pair)) {
    errors.push(`${k.pair}\n    now matches the contract — delete it from known-drift.json`);
  }
}

if (notes.length) console.log(`\nNotes\n\n  ${notes.join('\n\n  ')}\n`);
if (known.length) {
  console.log(
    `Known drift — ${known.length}, pre-existing, not caused by this change\n\n  ` +
      `${known.join('\n\n  ')}\n\n  (listed in known-drift.json; run with --strict to fail on these)\n`,
  );
}
if (errors.length) {
  console.error(`\nEnum drift — ${errors.length} error${errors.length > 1 ? 's' : ''}\n\n  ${errors.join('\n\n  ')}\n`);
  process.exit(1);
}
console.log(
  `Enum parity OK — no new drift across ${PAIRS.length} declarations` +
    `${known.length ? `, ${known.length} known issue${known.length > 1 ? 's' : ''} outstanding` : ''}.`,
);
