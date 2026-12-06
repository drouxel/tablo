import type {
  KnockoutEntrantRecord,
  KnockoutEntrantRepository,
  MatchPhase,
} from '@tablo/application';
import type { Kysely } from 'kysely';
import type { DatabaseSchema } from '../database/database-schema';

export class KyselyKnockoutEntrantRepository implements KnockoutEntrantRepository {
  constructor(private readonly database: Kysely<DatabaseSchema>) {}

  async listByBracket(_tournamentId: string, bracketId: string): Promise<KnockoutEntrantRecord[]> {
    const rows = await this.database
      .selectFrom('knockout_entrants')
      .selectAll()
      .where('bracket_id', '=', bracketId)
      .orderBy('tree')
      .orderBy('seed_index')
      .execute();
    return rows.map((row) => ({
      tree: row.tree as Exclude<MatchPhase, 'POOL'>,
      seedIndex: row.seed_index,
      playerId: row.player_id,
      poolId: row.pool_id,
    }));
  }

  async replace(
    _tournamentId: string,
    bracketId: string,
    entrants: readonly KnockoutEntrantRecord[],
  ): Promise<void> {
    await this.database
      .deleteFrom('knockout_entrants')
      .where('bracket_id', '=', bracketId)
      .execute();
    if (entrants.length === 0) {
      return;
    }
    await this.database
      .insertInto('knockout_entrants')
      .values(
        entrants.map((entrant) => ({
          bracket_id: bracketId,
          tree: entrant.tree,
          seed_index: entrant.seedIndex,
          player_id: entrant.playerId,
          pool_id: entrant.poolId,
        })),
      )
      .execute();
  }
}
