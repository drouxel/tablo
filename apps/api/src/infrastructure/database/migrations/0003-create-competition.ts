import { sql, type Kysely } from 'kysely';

export async function up(database: Kysely<unknown>): Promise<void> {
  await createPlayersTable(database);
  await createBracketsTable(database);
  await createRegistrationsTable(database);
  await createPoolTables(database);
  await createMatchesTable(database);
}

export async function down(database: Kysely<unknown>): Promise<void> {
  for (const table of [
    'matches',
    'pool_players',
    'pools',
    'bracket_registrations',
    'brackets',
    'players',
  ]) {
    await database.schema.dropTable(table).execute();
  }
}

async function createPlayersTable(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable('players')
    .addColumn('id', 'uuid', (column) => column.primaryKey())
    .addColumn('tournament_id', 'uuid', (column) =>
      column.notNull().references('tournaments.id').onDelete('cascade'),
    )
    .addColumn('first_name', 'text', (column) => column.notNull())
    .addColumn('last_name', 'text', (column) => column.notNull())
    .addColumn('rating', 'integer', (column) =>
      column
        .notNull()
        .defaultTo(0)
        .check(sql`rating >= 0`),
    )
    .addColumn('global_status', 'text', (column) =>
      column
        .notNull()
        .defaultTo('PRESENT')
        .check(sql`global_status in ('PRESENT', 'ABSENT', 'FORFAIT')`),
    )
    .addColumn('created_at', 'timestamptz', (column) => column.notNull().defaultTo(sql`now()`))
    .execute();
  await database.schema
    .createIndex('players_tournament_id_index')
    .on('players')
    .column('tournament_id')
    .execute();
}

async function createBracketsTable(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable('brackets')
    .addColumn('id', 'uuid', (column) => column.primaryKey())
    .addColumn('tournament_id', 'uuid', (column) =>
      column.notNull().references('tournaments.id').onDelete('cascade'),
    )
    .addColumn('name', 'text', (column) => column.notNull())
    .addColumn('name_key', 'text', (column) => column.notNull())
    .addColumn('format', 'text', (column) =>
      column
        .notNull()
        .check(sql`format in ('POULES_PUIS_TABLEAU', 'TABLEAU_DIRECT', 'POULE_UNIQUE')`),
    )
    .addColumn('sets_to_win', 'integer', (column) =>
      column.notNull().check(sql`sets_to_win between 1 and 4`),
    )
    .addColumn('points_per_set', 'integer', (column) =>
      column.notNull().check(sql`points_per_set in (11, 15, 21)`),
    )
    .addColumn('exclusive_group', 'text')
    .addColumn('pool_size', 'integer', (column) => column.check(sql`pool_size in (3, 4)`))
    .addColumn('qualifiers_per_pool', 'integer')
    .addColumn('has_consolation', 'boolean')
    .addColumn('has_main_full_ranking', 'boolean')
    .addColumn('has_consolation_full_ranking', 'boolean')
    .addColumn('status', 'text', (column) =>
      column
        .notNull()
        .defaultTo('BROUILLON')
        .check(sql`status in ('BROUILLON', 'ACTIF')`),
    )
    .addColumn('created_at', 'timestamptz', (column) => column.notNull().defaultTo(sql`now()`))
    .addUniqueConstraint('brackets_tournament_name_key_unique', ['tournament_id', 'name_key'])
    .addCheckConstraint(
      'pool_phase_only_for_pools_then_bracket',
      sql`(format = 'POULES_PUIS_TABLEAU') = (pool_size is not null)`,
    )
    .execute();
}

async function createRegistrationsTable(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable('bracket_registrations')
    .addColumn('player_id', 'uuid', (column) =>
      column.notNull().references('players.id').onDelete('cascade'),
    )
    .addColumn('bracket_id', 'uuid', (column) =>
      column.notNull().references('brackets.id').onDelete('cascade'),
    )
    .addPrimaryKeyConstraint('bracket_registrations_pkey', ['player_id', 'bracket_id'])
    .execute();
}

async function createPoolTables(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable('pools')
    .addColumn('id', 'uuid', (column) => column.primaryKey())
    .addColumn('bracket_id', 'uuid', (column) =>
      column.notNull().references('brackets.id').onDelete('cascade'),
    )
    .addColumn('name', 'text', (column) => column.notNull())
    .addColumn('position', 'integer', (column) => column.notNull())
    .addUniqueConstraint('pools_bracket_name_unique', ['bracket_id', 'name'])
    .execute();
  await database.schema
    .createTable('pool_players')
    .addColumn('pool_id', 'uuid', (column) =>
      column.notNull().references('pools.id').onDelete('cascade'),
    )
    .addColumn('player_id', 'uuid', (column) =>
      column.notNull().references('players.id').onDelete('cascade'),
    )
    .addColumn('position', 'integer', (column) => column.notNull())
    .addPrimaryKeyConstraint('pool_players_pkey', ['pool_id', 'player_id'])
    .execute();
}

async function createMatchesTable(database: Kysely<unknown>): Promise<void> {
  await database.schema
    .createTable('matches')
    .addColumn('id', 'uuid', (column) => column.primaryKey())
    .addColumn('bracket_id', 'uuid', (column) =>
      column.notNull().references('brackets.id').onDelete('cascade'),
    )
    .addColumn('pool_id', 'uuid', (column) => column.references('pools.id').onDelete('cascade'))
    .addColumn('phase', 'text', (column) =>
      column
        .notNull()
        .defaultTo('POOL')
        .check(sql`phase in ('POOL')`),
    )
    .addColumn('position', 'integer', (column) => column.notNull())
    .addColumn('player1_id', 'uuid', (column) => column.references('players.id'))
    .addColumn('player2_id', 'uuid', (column) => column.references('players.id'))
    .addColumn('status', 'text', (column) =>
      column
        .notNull()
        .defaultTo('PRET')
        .check(sql`status in ('EN_ATTENTE', 'PRET', 'EN_COURS', 'A_VALIDER', 'TERMINE')`),
    )
    .addColumn('winner_id', 'uuid', (column) => column.references('players.id'))
    .addColumn('forfeited_player_id', 'uuid', (column) => column.references('players.id'))
    .addColumn('created_at', 'timestamptz', (column) => column.notNull().defaultTo(sql`now()`))
    .execute();
  await database.schema
    .createIndex('matches_bracket_id_index')
    .on('matches')
    .column('bracket_id')
    .execute();
}
