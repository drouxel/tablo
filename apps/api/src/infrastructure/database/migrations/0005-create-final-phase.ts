import { sql, type Kysely } from 'kysely';

export async function up(database: Kysely<unknown>): Promise<void> {
  await sql`alter table matches drop constraint if exists matches_phase_check`.execute(database);
  await database.schema
    .alterTable('matches')
    .addCheckConstraint('matches_phase_check', sql`phase in ('POOL', 'MAIN', 'CONSOLATION')`)
    .execute();
  await database.schema
    .alterTable('matches')
    .addColumn('node_key', 'text')
    .addColumn('round_name', 'text')
    .execute();
  await database.schema
    .createIndex('matches_bracket_node_key_unique')
    .on('matches')
    .columns(['bracket_id', 'node_key'])
    .unique()
    .where(sql.ref('node_key'), 'is not', null)
    .execute();
  await database.schema
    .alterTable('pools')
    .addColumn('tie_order', 'jsonb', (column) => column.notNull().defaultTo(sql`'[]'::jsonb`))
    .execute();
  await database.schema
    .createTable('knockout_entrants')
    .addColumn('bracket_id', 'uuid', (column) =>
      column.notNull().references('brackets.id').onDelete('cascade'),
    )
    .addColumn('tree', 'text', (column) =>
      column.notNull().check(sql`tree in ('MAIN', 'CONSOLATION')`),
    )
    .addColumn('seed_index', 'integer', (column) => column.notNull())
    .addColumn('player_id', 'uuid', (column) => column.notNull().references('players.id'))
    .addColumn('pool_id', 'uuid', (column) => column.references('pools.id').onDelete('set null'))
    .addPrimaryKeyConstraint('knockout_entrants_pkey', ['bracket_id', 'tree', 'seed_index'])
    .execute();
}

export async function down(database: Kysely<unknown>): Promise<void> {
  await database.schema.dropTable('knockout_entrants').execute();
  await database.schema.alterTable('pools').dropColumn('tie_order').execute();
  await database.schema.dropIndex('matches_bracket_node_key_unique').execute();
  await database.schema
    .alterTable('matches')
    .dropColumn('round_name')
    .dropColumn('node_key')
    .execute();
  await sql`alter table matches drop constraint if exists matches_phase_check`.execute(database);
  await database.schema
    .alterTable('matches')
    .addCheckConstraint('matches_phase_check', sql`phase in ('POOL')`)
    .execute();
}
