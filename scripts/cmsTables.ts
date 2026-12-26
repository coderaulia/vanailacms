import { getTableName, is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';

import * as schema from '@/db/schema';

/** The names of all tables in src/db/schema.ts. */
export const cmsTableNames = Object.values(schema)
  .filter((entry): entry is PgTable => is(entry, PgTable))
  .map((table) => getTableName(table));
