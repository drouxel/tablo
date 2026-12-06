import { sql, type Kysely } from 'kysely';

export async function up(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .alterTable('matches')
    .addColumn('table_number', 'integer')
    .addColumn('sets', 'jsonb')
    .addColumn('started_at', 'timestamptz')
    .addColumn('submitted_at', 'timestamptz')
    .addColumn('finished_at', 'timestamptz')
    .execute();
  await database.schema
    .alterTable('matches')
    .addCheckConstraint(
      'matches_table_matches_status',
      sql`(status in ('EN_COURS', 'A_VALIDER')) = (table_number is not null)`,
    )
    .execute();
  await database.schema
    .alterTable('tournament_tables')
    .addColumn('match_id', 'uuid', (column) =>
      column.unique().references('matches.id').onDelete('set null'),
    )
    .execute();
  await database.schema
    .createTable('domain_events')
    .addColumn('id', 'uuid', (column) => column.primaryKey().defaultTo(sql`gen_random_uuid()`))
    .addColumn('tournament_id', 'uuid', (column) =>
      column.notNull().references('tournaments.id').onDelete('cascade'),
    )
    .addColumn('type', 'text', (column) => column.notNull())
    .addColumn('payload', 'jsonb', (column) => column.notNull())
    .addColumn('occurred_at', 'timestamptz', (column) => column.notNull())
    .execute();
  await database.schema
    .createIndex('domain_events_tournament_occurred_index')
    .on('domain_events')
    .columns(['tournament_id', 'occurred_at'])
    .execute();
}

export async function down(database: Kysely<unknown>): Promise<void> {
  await database.schema.dropTable('domain_events').execute();
  await database.schema.alterTable('tournament_tables').dropColumn('match_id').execute();
  await database.schema
    .alterTable('matches')
    .dropConstraint('matches_table_matches_status')
    .execute();
  for (const column of ['table_number', 'sets', 'started_at', 'submitted_at', 'finished_at']) {
    await database.schema.alterTable('matches').dropColumn(column).execute();
  }
}
