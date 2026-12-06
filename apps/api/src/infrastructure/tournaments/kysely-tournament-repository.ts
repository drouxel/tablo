import type {
  NewTournament,
  TableRecord,
  TableStatus,
  TournamentReadPort,
  TournamentRecord,
  TournamentWritePort,
} from '@tablo/application';
import type { MultiBracketPolicy, ScoreEntryMode } from '@tablo/domain';
import { sql, type Kysely, type Selectable } from 'kysely';
import type { DatabaseSchema, TournamentsTable } from '../database/database-schema';

type TournamentRow = Selectable<TournamentsTable> & { tournament_date_text: string };

export class KyselyTournamentRepository implements TournamentReadPort, TournamentWritePort {
  constructor(private readonly database: Kysely<DatabaseSchema>) {}

  async createWithTables(tournament: NewTournament): Promise<void> {
    const policy = tournament.multiBracketPolicy;
    await this.database.transaction().execute(async (transaction) => {
      await transaction
        .insertInto('tournaments')
        .values({
          id: tournament.id,
          name: tournament.name,
          tournament_date: tournament.date,
          table_count: tournament.tableNumbers.length,
          multi_bracket_policy: policy.kind,
          max_brackets_per_player: policy.kind === 'MAX_N' ? policy.maximumBracketsPerPlayer : null,
          score_entry_mode: tournament.scoreEntryMode,
          referee_pin_hash: tournament.refereePinHash,
        })
        .execute();
      await transaction
        .insertInto('tournament_tables')
        .values(tournament.tableNumbers.map((number) => ({ tournament_id: tournament.id, number })))
        .execute();
    });
  }

  async updatePublicBaseUrl(tournamentId: string, publicBaseUrl: string | null): Promise<void> {
    await this.database
      .updateTable('tournaments')
      .set({ public_base_url: publicBaseUrl })
      .where('id', '=', tournamentId)
      .execute();
  }

  async findById(tournamentId: string): Promise<TournamentRecord | undefined> {
    const row = await this.database
      .selectFrom('tournaments')
      .selectAll()
      .select(sql<string>`to_char(tournament_date, 'YYYY-MM-DD')`.as('tournament_date_text'))
      .where('id', '=', tournamentId)
      .executeTakeFirst();
    return row === undefined ? undefined : toTournamentRecord(row);
  }

  async findTablesByTournamentId(tournamentId: string): Promise<TableRecord[]> {
    const rows = await this.database
      .selectFrom('tournament_tables')
      .select(['number', 'status'])
      .where('tournament_id', '=', tournamentId)
      .orderBy('number')
      .execute();
    return rows.map((row) => ({ number: row.number, status: row.status as TableStatus }));
  }
}

function toTournamentRecord(row: TournamentRow): TournamentRecord {
  return {
    id: row.id,
    name: row.name,
    date: row.tournament_date_text,
    tableCount: row.table_count,
    multiBracketPolicy: toMultiBracketPolicy(row),
    scoreEntryMode: row.score_entry_mode as ScoreEntryMode,
    publicBaseUrl: row.public_base_url,
    refereePinHash: row.referee_pin_hash,
    refereePinVersion: row.referee_pin_version,
  };
}

function toMultiBracketPolicy(row: TournamentRow): MultiBracketPolicy {
  if (row.multi_bracket_policy === 'MAX_N' && row.max_brackets_per_player !== null) {
    return { kind: 'MAX_N', maximumBracketsPerPlayer: row.max_brackets_per_player };
  }
  return row.multi_bracket_policy === 'EXCLUSIVE_GROUPS'
    ? { kind: 'EXCLUSIVE_GROUPS' }
    : { kind: 'UNLIMITED' };
}
