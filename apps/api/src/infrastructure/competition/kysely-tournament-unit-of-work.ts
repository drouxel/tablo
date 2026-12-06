import {
  TournamentNotFoundError,
  type CompetitionRepositories,
  type TournamentUnitOfWorkPort,
} from '@tablo/application';
import type { Kysely } from 'kysely';
import type { DatabaseSchema } from '../database/database-schema';
import { KyselyTournamentRepository } from '../tournaments/kysely-tournament-repository';
import { KyselyBracketRepository, KyselyRegistrationRepository } from './kysely-bracket-repository';
import { KyselyKnockoutEntrantRepository } from './kysely-knockout-entrant-repository';
import { KyselyPlayerRepository } from './kysely-player-repository';
import { KyselyMatchRepository, KyselyPoolRepository } from './kysely-pool-and-match-repositories';
import {
  KyselyDomainEventJournal,
  KyselyTableRepository,
} from './kysely-table-and-journal-repositories';

/** Construit les dépôts du module compétition sur une connexion ou une transaction donnée. */
export function buildCompetitionRepositories(
  database: Kysely<DatabaseSchema>,
): CompetitionRepositories {
  return {
    tournaments: new KyselyTournamentRepository(database),
    players: new KyselyPlayerRepository(database),
    registrations: new KyselyRegistrationRepository(database),
    brackets: new KyselyBracketRepository(database),
    pools: new KyselyPoolRepository(database),
    matches: new KyselyMatchRepository(database),
    knockoutEntrants: new KyselyKnockoutEntrantRepository(database),
    tables: new KyselyTableRepository(database),
    journal: new KyselyDomainEventJournal(database),
  };
}

export class KyselyTournamentUnitOfWork implements TournamentUnitOfWorkPort {
  constructor(private readonly database: Kysely<DatabaseSchema>) {}

  execute<Result>(
    tournamentId: string,
    work: (repositories: CompetitionRepositories) => Promise<Result>,
  ): Promise<Result> {
    return this.database.transaction().execute(async (transaction) => {
      const lockedTournament = await transaction
        .selectFrom('tournaments')
        .select('id')
        .where('id', '=', tournamentId)
        .forUpdate()
        .executeTakeFirst();
      if (lockedTournament === undefined) {
        throw new TournamentNotFoundError(tournamentId);
      }
      return work(buildCompetitionRepositories(transaction));
    });
  }
}
