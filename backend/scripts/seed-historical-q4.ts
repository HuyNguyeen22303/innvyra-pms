import 'dotenv/config';
import { createConnection } from 'mariadb';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseEnv } from '../src/config/env.js';
import { createPrisma, databaseOptions } from '../src/database/prisma.js';
import { localDatabaseUrl } from './local-seed/config.js';
import { LOCAL_PASSWORD, LOCAL_PLATFORM_EMAIL } from './local-seed/catalog.js';
import { HISTORICAL_DATABASE_NAME } from './historical-seed/catalog.js';
import { seedHistoricalQ4Dataset, sqlIdentifier } from './historical-seed/dataset.js';
import { verifyHistoricalQ4Dataset } from './historical-seed/verify.js';

const root = resolve(import.meta.dirname, '..');
const artifactDir = resolve(root, '.tmp/local-seed');

let stage = 'configuration';
let createdName: string | undefined;

async function main() {
  const args = process.argv.slice(2);
  const known = new Set(['--database', '--check']);
  for (let index = 0; index < args.length; index++) {
    if (!known.has(args[index]!)) throw new Error(`Invalid option: ${args[index]}`);
    if (args[index] === '--database') {
      if (!args[index + 1]) throw new Error('Database name is required');
      index++;
    }
  }
  const checking = args.includes('--check');
  const nameIndex = args.indexOf('--database');
  const current = parseEnv(process.env);
  if (current.NODE_ENV === 'production') {
    throw new Error('Local historical seeding is unavailable in production');
  }

  const name =
    nameIndex >= 0
      ? args[nameIndex + 1]!
      : checking
        ? new URL(current.DATABASE_URL).pathname.slice(1)
        : HISTORICAL_DATABASE_NAME;

  const sameTarget = new URL(current.DATABASE_URL).pathname === `/${name}`;
  const targetUrl = localDatabaseUrl(current.DATABASE_URL, name, !checking && !sameTarget);
  const env = parseEnv({
    ...process.env,
    DATABASE_URL: targetUrl,
    DATABASE_SSL: 'false',
    LOGIN_RATE_LIMIT_MAX: '10000',
    REFRESH_RATE_LIMIT_MAX: '10000',
  });
  if (!env.GUEST_ENCRYPTION_KEY || !env.GUEST_HASH_KEY) {
    throw new Error('Persistent guest keys must be configured');
  }

  await mkdir(artifactDir, { recursive: true });
  const prisma = createPrisma(targetUrl, false, '');

  try {
    if (!checking) {
      stage = 'create database';
      const { database: _database, ...options } = databaseOptions(targetUrl, false, '');
      void _database;
      const server = await createConnection({ ...options, allowPublicKeyRetrieval: true });
      try {
        const existing = await server.query<{ name: string }[]>(
          'SELECT SCHEMA_NAME name FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?',
          [name],
        );
        if (existing.length) {
          throw new Error(
            sameTarget
              ? 'Current application database cannot be seeded again'
              : `Database ${name} already exists; choose a separate local innvyra database`,
          );
        }
        await server.query(
          `CREATE DATABASE ${sqlIdentifier(name)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
        );
        createdName = name;
      } finally {
        await server.end();
      }

      stage = 'migrations';
      const migrateResult = spawnSync(
        process.execPath,
        [
          createRequire(import.meta.url).resolve('prisma/build/index.js'),
          'migrate',
          'deploy',
          '--config',
          resolve(root, 'prisma.config.ts'),
        ],
        {
          cwd: root,
          encoding: 'utf8',
          timeout: 120000,
          env: { ...process.env, DATABASE_URL: targetUrl, DATABASE_SSL: 'false' },
        },
      );
      if (migrateResult.error || migrateResult.status !== 0) {
        console.error(migrateResult.stderr || migrateResult.stdout);
        throw new Error('Cannot migrate the newly created database');
      }

      stage = 'seed historical Q4 records';
      const dataset = await seedHistoricalQ4Dataset(prisma, env, (msg) => console.info(msg));
      await writeFile(
        resolve(artifactDir, `${name}.manifest.json`),
        JSON.stringify(
          {
            ...dataset.manifest,
            persistent: true,
          },
          null,
          2,
        ),
      );
    }

    stage = 'verify relationships, balances, and Q4 reports';
    const report = await verifyHistoricalQ4Dataset(prisma, env);
    await writeFile(
      resolve(artifactDir, `${name}.verification.json`),
      JSON.stringify(report, null, 2),
    );
    if (!report.ok) {
      const failed = report.checks
        .filter((check) => check.failures)
        .map((check) => `${check.name}(${check.failures})`)
        .join(', ');
      throw new Error(`Verification failed: ${failed}`);
    }

    console.info(`\n✅ Local historical Q4 database ready: ${name}`);
    console.info(
      `✅ Verified ${report.foreignKeyCount} foreign keys and ${report.checks.length - report.foreignKeyCount} business/report checks; 0 violations.`,
    );
    console.info(
      'Rows:',
      JSON.stringify({
        hotels: report.counts.hotels,
        rooms: report.counts.rooms,
        staff: report.counts.staff_users,
        guests: report.counts.guests,
        reservations: report.counts.reservations,
        stays: report.counts.stays,
        room_occupancies: report.counts.room_occupancies,
        folios: report.counts.folios,
        payments: report.counts.payments,
        stock_receipts: report.counts.stock_receipts,
        stock_issues: report.counts.stock_issues,
        inventory_movements: report.counts.inventory_movements,
        housekeeping_tasks: report.counts.housekeeping_tasks,
        maintenance_blocks: report.counts.maintenance_blocks,
      }),
    );
    for (const h of report.hotelSummaries) {
      console.info(`\n=== ${h.code} (${h.name}) ===`);
      for (const m of h.months) {
        console.info(
          `  ${m.month}: res=${m.reservationsCreated}, nights=${m.occupiedRoomNights}/${m.sellableRoomNights} (${m.occupancyRate}%), room=${m.roomCharges}, svc=${m.serviceCharges}, cash=${m.netCashCollected}, proc=${m.procurementExpense} (${m.procurementReceipts} rcpts), supPaid=${m.netSupplierPaid}, netAfterSup=${m.netCashAfterSupplies}, hk=${m.completedHousekeeping}/${m.inspectedHousekeeping}, maintNights=${m.maintenanceBlockedNights}`,
        );
      }
      console.info(
        `  Q4 TOTAL: billed=${h.q4Totals.netBilledCharges}, cash=${h.q4Totals.netCashCollected}, supPaid=${h.q4Totals.netSupplierPaid}, netAfterSup=${h.q4Totals.netCashAfterSupplies}, folioOut=${h.q4Totals.folioOutstanding}, supOut=${h.q4Totals.supplierOutstanding}`,
      );
    }
    console.info(`\nPlatform login: ${LOCAL_PLATFORM_EMAIL} / ${LOCAL_PASSWORD}`);
    console.info(`Reports written to: ${artifactDir}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(`Historical Q4 seed failed during ${stage}:`, error instanceof Error ? error.message : error);
  if (createdName) {
    console.error(`New database ${createdName} was retained for inspection. No existing database was modified.`);
  }
  process.exitCode = 1;
});
