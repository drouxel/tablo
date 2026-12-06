import { PGlite } from '@electric-sql/pglite';
import { Kysely } from 'kysely';
import { describe, expect, it } from 'vitest';
import { PgliteDialect } from '../../../test-support/pglite-dialect';
import type { DatabaseSchema } from './database-schema';
import { migrateToLatest } from './migrate-to-latest';

function createEmptyDatabase(): Kysely<DatabaseSchema> {
  return new Kysely<DatabaseSchema>({ dialect: new PgliteDialect(new PGlite()) });
}

describe('migrateToLatest', () => {
  it('creates the instance settings table with a unique key', async () => {
    const database = createEmptyDatabase();

    const appliedMigrations = await migrateToLatest(database);
    await database
      .insertInto('instance_settings')
      .values({ key: 'jwt-secret', value: 'secret' })
      .execute();
    const duplicateInsertion = database
      .insertInto('instance_settings')
      .values({ key: 'jwt-secret', value: 'other' })
      .execute();

    expect(appliedMigrations).toEqual([
      '0001_create_instance_settings',
      '0002_create_tournaments',
      '0003_create_competition',
      '0004_create_match_lifecycle',
      '0005_create_final_phase',
    ]);
    await expect(duplicateInsertion).rejects.toThrow();
    await database.destroy();
  });

  it('applies nothing when the schema is already up to date', async () => {
    const database = createEmptyDatabase();
    await migrateToLatest(database);

    const appliedMigrations = await migrateToLatest(database);

    expect(appliedMigrations).toEqual([]);
    await database.destroy();
  });
});
