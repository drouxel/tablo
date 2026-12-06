import { PGlite } from '@electric-sql/pglite';
import { Kysely } from 'kysely';
import type { DatabaseSchema } from '../src/infrastructure/database/database-schema';
import { migrateToLatest } from '../src/infrastructure/database/migrate-to-latest';
import { PgliteDialect } from './pglite-dialect';

export async function createMigratedTestDatabase(): Promise<Kysely<DatabaseSchema>> {
  const database = new Kysely<DatabaseSchema>({ dialect: new PgliteDialect(new PGlite()) });
  await migrateToLatest(database);
  return database;
}
