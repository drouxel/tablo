import type { Kysely } from 'kysely';
import { Migrator, type Migration } from 'kysely/migration';
import * as createInstanceSettings from './migrations/0001-create-instance-settings';
import * as createTournaments from './migrations/0002-create-tournaments';
import * as createCompetition from './migrations/0003-create-competition';
import * as createMatchLifecycle from './migrations/0004-create-match-lifecycle';

const migrations: Record<string, Migration> = {
  '0001_create_instance_settings': createInstanceSettings,
  '0002_create_tournaments': createTournaments,
  '0003_create_competition': createCompetition,
  '0004_create_match_lifecycle': createMatchLifecycle,
};

/** Applique les migrations en attente et retourne les noms des migrations exécutées. */
export async function migrateToLatest<Schema>(database: Kysely<Schema>): Promise<string[]> {
  const migrator = new Migrator({
    db: database,
    provider: { getMigrations: () => Promise.resolve(migrations) },
  });
  const { error, results } = await migrator.migrateToLatest();
  if (error) {
    throw error instanceof Error ? error : new Error('Migration failed', { cause: error });
  }
  return (results ?? []).map((result) => result.migrationName);
}
