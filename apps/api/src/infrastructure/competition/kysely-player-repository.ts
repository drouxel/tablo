import type {
  NewPlayer,
  NewPlayerWithRegistrations,
  PlayerRecord,
  PlayerRepository,
} from '@tablo/application';
import type { PlayerGlobalStatus, PlayerIdentity } from '@tablo/domain';
import type { Kysely, Selectable } from 'kysely';
import type { DatabaseSchema, PlayersTable } from '../database/database-schema';

export class KyselyPlayerRepository implements PlayerRepository {
  constructor(private readonly database: Kysely<DatabaseSchema>) {}

  async findById(tournamentId: string, playerId: string): Promise<PlayerRecord | undefined> {
    const row = await this.database
      .selectFrom('players')
      .selectAll()
      .where('tournament_id', '=', tournamentId)
      .where('id', '=', playerId)
      .executeTakeFirst();
    return row === undefined ? undefined : (await this.withBracketIds([row]))[0];
  }

  async listByTournament(tournamentId: string): Promise<PlayerRecord[]> {
    const rows = await this.database
      .selectFrom('players')
      .selectAll()
      .where('tournament_id', '=', tournamentId)
      .orderBy('last_name')
      .orderBy('first_name')
      .orderBy('created_at')
      .execute();
    return this.withBracketIds(rows);
  }

  async listRegisteredInBracket(tournamentId: string, bracketId: string): Promise<PlayerRecord[]> {
    const rows = await this.database
      .selectFrom('players')
      .innerJoin('bracket_registrations', 'bracket_registrations.player_id', 'players.id')
      .selectAll('players')
      .where('players.tournament_id', '=', tournamentId)
      .where('bracket_registrations.bracket_id', '=', bracketId)
      .orderBy('players.created_at')
      .orderBy('players.id')
      .execute();
    return this.withBracketIds(rows);
  }

  async create(tournamentId: string, player: NewPlayer): Promise<void> {
    await this.database
      .insertInto('players')
      .values({
        id: player.id,
        tournament_id: tournamentId,
        first_name: player.firstName,
        last_name: player.lastName,
        rating: player.rating,
      })
      .execute();
  }

  async createManyWithRegistrations(
    tournamentId: string,
    players: readonly NewPlayerWithRegistrations[],
  ): Promise<void> {
    if (players.length === 0) {
      return;
    }
    await this.database
      .insertInto('players')
      .values(
        players.map((player) => ({
          id: player.id,
          tournament_id: tournamentId,
          first_name: player.firstName,
          last_name: player.lastName,
          rating: player.rating,
        })),
      )
      .execute();
    const registrations = players.flatMap((player) =>
      player.bracketIds.map((bracketId) => ({ player_id: player.id, bracket_id: bracketId })),
    );
    if (registrations.length > 0) {
      await this.database.insertInto('bracket_registrations').values(registrations).execute();
    }
  }

  async updateIdentity(
    tournamentId: string,
    playerId: string,
    identity: PlayerIdentity,
  ): Promise<void> {
    await this.database
      .updateTable('players')
      .set({
        first_name: identity.firstName,
        last_name: identity.lastName,
        rating: identity.rating,
      })
      .where('tournament_id', '=', tournamentId)
      .where('id', '=', playerId)
      .execute();
  }

  async updateGlobalStatus(
    tournamentId: string,
    playerId: string,
    globalStatus: PlayerGlobalStatus,
  ): Promise<void> {
    await this.database
      .updateTable('players')
      .set({ global_status: globalStatus })
      .where('tournament_id', '=', tournamentId)
      .where('id', '=', playerId)
      .execute();
  }

  async delete(tournamentId: string, playerId: string): Promise<void> {
    await this.database
      .deleteFrom('players')
      .where('tournament_id', '=', tournamentId)
      .where('id', '=', playerId)
      .execute();
  }

  private async withBracketIds(rows: readonly Selectable<PlayersTable>[]): Promise<PlayerRecord[]> {
    if (rows.length === 0) {
      return [];
    }
    const registrations = await this.database
      .selectFrom('bracket_registrations')
      .innerJoin('brackets', 'brackets.id', 'bracket_registrations.bracket_id')
      .select(['bracket_registrations.player_id', 'bracket_registrations.bracket_id'])
      .where(
        'bracket_registrations.player_id',
        'in',
        rows.map((row) => row.id),
      )
      .orderBy('brackets.created_at')
      .orderBy('brackets.id')
      .execute();
    return rows.map((row) => ({
      id: row.id,
      firstName: row.first_name,
      lastName: row.last_name,
      rating: row.rating,
      globalStatus: row.global_status as PlayerGlobalStatus,
      bracketIds: registrations
        .filter((registration) => registration.player_id === row.id)
        .map((registration) => registration.bracket_id),
    }));
  }
}
