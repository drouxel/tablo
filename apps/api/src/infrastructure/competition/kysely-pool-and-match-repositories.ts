import type {
  MatchRecord,
  MatchRepository,
  MatchUpdate,
  NewMatch,
  NewPool,
  PoolContentUpdate,
  PoolRecord,
  PoolRepository,
} from '@tablo/application';
import type { MatchStatus, SetScore } from '@tablo/domain';
import type { Kysely, Selectable } from 'kysely';
import type { DatabaseSchema, MatchesTable } from '../database/database-schema';

export class KyselyPoolRepository implements PoolRepository {
  constructor(private readonly database: Kysely<DatabaseSchema>) {}

  async listByBracket(_tournamentId: string, bracketId: string): Promise<PoolRecord[]> {
    const pools = await this.database
      .selectFrom('pools')
      .select(['id', 'name'])
      .where('bracket_id', '=', bracketId)
      .orderBy('position')
      .execute();
    if (pools.length === 0) {
      return [];
    }
    const members = await this.database
      .selectFrom('pool_players')
      .select(['pool_id', 'player_id'])
      .where(
        'pool_id',
        'in',
        pools.map((pool) => pool.id),
      )
      .orderBy('position')
      .execute();
    return pools.map((pool) => ({
      id: pool.id,
      name: pool.name,
      playerIds: members
        .filter((member) => member.pool_id === pool.id)
        .map((member) => member.player_id),
    }));
  }

  async replacePools(
    _tournamentId: string,
    bracketId: string,
    pools: readonly NewPool[],
  ): Promise<void> {
    await this.database
      .deleteFrom('matches')
      .where('bracket_id', '=', bracketId)
      .where('phase', '=', 'POOL')
      .execute();
    await this.database.deleteFrom('pools').where('bracket_id', '=', bracketId).execute();
    for (const [index, pool] of pools.entries()) {
      await this.database
        .insertInto('pools')
        .values({ id: pool.id, bracket_id: bracketId, name: pool.name, position: index + 1 })
        .execute();
      await this.insertMembers(pool.id, pool.playerIds);
      await this.insertMatches(bracketId, pool.matches);
    }
  }

  async replacePoolContents(
    _tournamentId: string,
    bracketId: string,
    updates: readonly PoolContentUpdate[],
  ): Promise<void> {
    for (const update of updates) {
      await this.database.deleteFrom('pool_players').where('pool_id', '=', update.poolId).execute();
      await this.database.deleteFrom('matches').where('pool_id', '=', update.poolId).execute();
      await this.insertMembers(update.poolId, update.playerIds);
      await this.insertMatches(bracketId, update.matches);
    }
  }

  private async insertMembers(poolId: string, playerIds: readonly string[]): Promise<void> {
    if (playerIds.length === 0) {
      return;
    }
    await this.database
      .insertInto('pool_players')
      .values(
        playerIds.map((playerId, index) => ({
          pool_id: poolId,
          player_id: playerId,
          position: index + 1,
        })),
      )
      .execute();
  }

  private async insertMatches(bracketId: string, matches: readonly NewMatch[]): Promise<void> {
    if (matches.length === 0) {
      return;
    }
    await this.database
      .insertInto('matches')
      .values(
        matches.map((match) => ({
          id: match.id,
          bracket_id: bracketId,
          pool_id: match.poolId,
          position: match.position,
          player1_id: match.player1Id,
          player2_id: match.player2Id,
        })),
      )
      .execute();
  }
}

export class KyselyMatchRepository implements MatchRepository {
  constructor(private readonly database: Kysely<DatabaseSchema>) {}

  async findById(tournamentId: string, matchId: string): Promise<MatchRecord | undefined> {
    const row = await this.database
      .selectFrom('matches')
      .innerJoin('brackets', 'brackets.id', 'matches.bracket_id')
      .selectAll('matches')
      .where('brackets.tournament_id', '=', tournamentId)
      .where('matches.id', '=', matchId)
      .executeTakeFirst();
    return row === undefined ? undefined : toMatchRecord(row);
  }

  async listByBracket(_tournamentId: string, bracketId: string): Promise<MatchRecord[]> {
    const rows = await this.database
      .selectFrom('matches')
      .leftJoin('pools', 'pools.id', 'matches.pool_id')
      .selectAll('matches')
      .where('matches.bracket_id', '=', bracketId)
      .orderBy('pools.position')
      .orderBy('matches.position')
      .execute();
    return rows.map(toMatchRecord);
  }

  async listInActiveBrackets(tournamentId: string): Promise<MatchRecord[]> {
    const rows = await this.database
      .selectFrom('matches')
      .innerJoin('brackets', 'brackets.id', 'matches.bracket_id')
      .leftJoin('pools', 'pools.id', 'matches.pool_id')
      .selectAll('matches')
      .where('brackets.tournament_id', '=', tournamentId)
      .where('brackets.status', '=', 'ACTIF')
      .orderBy('brackets.created_at')
      .orderBy('brackets.id')
      .orderBy('pools.position')
      .orderBy('matches.position')
      .execute();
    return rows.map(toMatchRecord);
  }

  async save(_tournamentId: string, matchId: string, update: MatchUpdate): Promise<void> {
    await this.database
      .updateTable('matches')
      .set({
        status: update.status,
        table_number: update.tableNumber,
        sets: update.sets === null ? null : JSON.stringify(update.sets),
        winner_id: update.winnerId,
        forfeited_player_id: update.forfeitedPlayerId,
        started_at: update.startedAt,
        submitted_at: update.submittedAt,
        finished_at: update.finishedAt,
      })
      .where('id', '=', matchId)
      .execute();
  }
}

function toMatchRecord(row: Selectable<MatchesTable>): MatchRecord {
  return {
    id: row.id,
    bracketId: row.bracket_id,
    poolId: row.pool_id,
    position: row.position,
    player1Id: row.player1_id,
    player2Id: row.player2_id,
    status: row.status as MatchStatus,
    tableNumber: row.table_number,
    sets: row.sets === null ? null : (row.sets as SetScore[]),
    winnerId: row.winner_id,
    forfeitedPlayerId: row.forfeited_player_id,
    startedAt: row.started_at,
    submittedAt: row.submitted_at,
    finishedAt: row.finished_at,
  };
}
