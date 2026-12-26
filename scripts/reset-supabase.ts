import '../src/services/loadLocalEnv';

import { sql } from 'drizzle-orm';

import { getDb } from '@/db/client';

import { cmsTableNames } from './cmsTables';

const forced = process.argv.includes('--force') || process.argv.includes('--yes');

async function main() {
  if (!forced) {
    console.error('Refusing to reset CMS schema without --force or --yes.\nRun: npm run db:reset -- --force');
    process.exit(1);
  }

  const db = getDb();
  for (const name of cmsTableNames) {
    await db.execute(sql`DROP TABLE IF EXISTS ${sql.identifier(name)} CASCADE`);
  }
  // Without its history, db:migrate builds the tables again.
  await db.execute(sql`DROP TABLE IF EXISTS drizzle.__drizzle_migrations`);

  console.log(`Dropped the CMS tables: ${cmsTableNames.join(', ')}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
