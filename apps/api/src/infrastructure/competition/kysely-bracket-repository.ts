import type { BracketRecord, BracketRepository, RegistrationRepository } from '@tablo/application';
import {
  buildBracketNameKey,
  type BracketConfiguration,
  type BracketFormat,
  type BracketStatus,
  type PoolPhaseSettings,
} from '@tablo/domain';
import { sql, type Kysely, type Selectable } from 'kysely';
import type { BracketsTable, DatabaseSchema } from '../database/database-schema';

type BracketRow = Selectable<BracketsTable> & { registered_player_count: number };

export class KyselyRegistrationRepository implements RegistrationRepository {
  constructor(private readonly database: Kysely<DatabaseSchema>) {}

  async add(_tournamentId: string, playerId: string, bracketId: string): Promise<void> {
    await this.database
      .insertInto('bracket_registrations')
      .values({ player_id: playerId, bracket_id: bracketId })
      .execute();
  }

  async remove(_tournamentId: string, playerId: string, bracketId: string): Promise<void> {
    await this.database
      .deleteFrom('bracket_registrations')
      .where('player_id', '=', playerId)
      .where('bracket_id', '=', bracketId)
      .execute();
  }
}

export class KyselyBracketRepository implements BracketRepository {
  constructor(private readonly database: Kysely<DatabaseSchema>) {}

  async findById(tournamentId: string, bracketId: string): Promise<BracketRecord | undefined> {
    const row = await this.selectWithCount()
      .where('brackets.tournament_id', '=', tournamentId)
      .where('brackets.id', '=', bracketId)
      .executeTakeFirst();
    return row === undefined ? undefined : toBracketRecord(row);
  }

  async listByTournament(tournamentId: string): Promise<BracketRecord[]> {
    const rows = await this.selectWithCount()
      .where('brackets.tournament_id', '=', tournamentId)
      .orderBy('brackets.created_at')
      .orderBy('brackets.id')
      .execute();
    return rows.map(toBracketRecord);
  }

  async create(
    tournamentId: string,
    bracketId: string,
    configuration: BracketConfiguration,
  ): Promise<void> {
    await this.database
      .insertInto('brackets')
      .values({ id: bracketId, tournament_id: tournamentId, ...toColumns(configuration) })
      .execute();
  }

  async update(
    tournamentId: string,
    bracketId: string,
    configuration: BracketConfiguration,
  ): Promise<void> {
    await this.database
      .updateTable('brackets')
      .set(toColumns(configuration))
      .where('tournament_id', '=', tournamentId)
      .where('id', '=', bracketId)
      .execute();
  }

  async updateStatus(
    tournamentId: string,
    bracketId: string,
    status: BracketStatus,
  ): Promise<void> {
    await this.database
      .updateTable('brackets')
      .set({ status })
      .where('tournament_id', '=', tournamentId)
      .where('id', '=', bracketId)
      .execute();
  }

  async delete(tournamentId: string, bracketId: string): Promise<void> {
    await this.database
      .deleteFrom('brackets')
      .where('tournament_id', '=', tournamentId)
      .where('id', '=', bracketId)
      .execute();
  }

  private selectWithCount() {
    return this.database
      .selectFrom('brackets')
      .selectAll('brackets')
      .select(
        sql<number>`(select count(*)::int from bracket_registrations where bracket_id = brackets.id)`.as(
          'registered_player_count',
        ),
      );
  }
}

function toColumns(configuration: BracketConfiguration) {
  return {
    name: configuration.name,
    name_key: buildBracketNameKey(configuration.name),
    format: configuration.format,
    sets_to_win: configuration.setsToWin,
    points_per_set: configuration.pointsPerSet,
    exclusive_group: configuration.exclusiveGroup,
    ...toPoolPhaseColumns(configuration.poolPhase),
  };
}

const NO_POOL_PHASE_COLUMNS = {
  pool_size: null,
  qualifiers_per_pool: null,
  has_consolation: null,
  has_main_full_ranking: null,
  has_consolation_full_ranking: null,
};

function toPoolPhaseColumns(poolPhase: PoolPhaseSettings | null) {
  if (poolPhase === null) {
    return NO_POOL_PHASE_COLUMNS;
  }
  return {
    pool_size: poolPhase.poolSize,
    qualifiers_per_pool: poolPhase.qualifiersPerPool,
    has_consolation: poolPhase.hasConsolation,
    has_main_full_ranking: poolPhase.hasMainFullRanking,
    has_consolation_full_ranking: poolPhase.hasConsolationFullRanking,
  };
}

function toBracketRecord(row: BracketRow): BracketRecord {
  return {
    id: row.id,
    name: row.name,
    format: row.format as BracketFormat,
    setsToWin: row.sets_to_win,
    pointsPerSet: row.points_per_set,
    exclusiveGroup: row.exclusive_group,
    poolPhase: toPoolPhase(row),
    status: row.status as BracketStatus,
    registeredPlayerCount: row.registered_player_count,
  };
}

function toPoolPhase(row: BracketRow): PoolPhaseSettings | null {
  if (row.pool_size === null) {
    return null;
  }
  return {
    poolSize: row.pool_size as PoolPhaseSettings['poolSize'],
    qualifiersPerPool: row.qualifiers_per_pool ?? 1,
    hasConsolation: row.has_consolation ?? false,
    hasMainFullRanking: row.has_main_full_ranking ?? false,
    hasConsolationFullRanking: row.has_consolation_full_ranking ?? false,
  };
}
