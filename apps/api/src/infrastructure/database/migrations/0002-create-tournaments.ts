import { sql, type Kysely } from 'kysely';

export async function up(database: Kysely<unknown>): Promise<void> {
  await createTournamentsTable(database);
  await createTournamentTablesTable(database);
}

export async function down(database: Kysely<unknown>): Promise<void> {
  await database.schema.dropTable('tournament_tables').execute();
  await database.schema.dropTable('tournaments').execute();
}

async function createTournamentsTable(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable('tournaments')
    .addColumn('id', 'uuid', (column) => column.primaryKey())
    .addColumn('name', 'text', (column) => column.notNull())
    .addColumn('tournament_date', 'date', (column) => column.notNull())
    .addColumn('table_count', 'integer', (column) =>
      column.notNull().check(sql`table_count between 1 and 64`),
    )
    .addColumn('multi_bracket_policy', 'text', (column) =>
      column
        .notNull()
        .check(sql`multi_bracket_policy in ('UNLIMITED', 'MAX_N', 'EXCLUSIVE_GROUPS')`),
    )
    .addColumn('max_brackets_per_player', 'integer')
    .addColumn('score_entry_mode', 'text', (column) =>
      column.notNull().check(sql`score_entry_mode in ('QR_CODE', 'PAPER_SHEET', 'HYBRID')`),
    )
    .addColumn('referee_pin_hash', 'text', (column) => column.notNull())
    .addColumn('referee_pin_version', 'integer', (column) => column.notNull().defaultTo(1))
    .addColumn('public_base_url', 'text')
    .addColumn('created_at', 'timestamptz', (column) => column.notNull().defaultTo(sql`now()`))
    .addCheckConstraint(
      'max_brackets_required_for_max_n',
      sql`(multi_bracket_policy = 'MAX_N') = (max_brackets_per_player is not null)`,
    )
    .execute();
}

async function createTournamentTablesTable(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable('tournament_tables')
    .addColumn('tournament_id', 'uuid', (column) =>
      column.notNull().references('tournaments.id').onDelete('cascade'),
    )
    .addColumn('number', 'integer', (column) => column.notNull())
    .addColumn('status', 'text', (column) =>
      column
        .notNull()
        .defaultTo('LIBRE')
        .check(sql`status in ('LIBRE', 'OCCUPEE')`),
    )
    .addPrimaryKeyConstraint('tournament_tables_pkey', ['tournament_id', 'number'])
    .execute();
}
