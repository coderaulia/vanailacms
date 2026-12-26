import '../src/services/loadLocalEnv';

import { sql } from 'drizzle-orm';

import { getDb } from '@/db/client';

import { cmsTableNames } from './cmsTables';

const forced = process.argv.includes('--force') || process.argv.includes('--yes');

async function main() {
  if (!forced) {
    console.error('Refusing to purge CMS data without --force or --yes.\nRun: npm run db:purge -- --force');
    process.exit(1);
  }

  const names = sql.join(cmsTableNames.map((name) => sql.identifier(name)), sql`, `);
  await getDb().execute(sql`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`);

  console.log(`Emptied the CMS tables: ${cmsTableNames.join(', ')}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
