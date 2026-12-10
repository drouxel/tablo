import {
  buildPlayerKey,
  planPlayerImport,
  type PlayerImportPlan,
  type PlayerImportRow,
} from '@tablo/domain';
import { PlayerImportRejectedError } from '../errors';
import type {
  CompetitionRepositories,
  NewPlayerWithRegistrations,
  TournamentUnitOfWorkPort,
} from '../ports/competition-ports';
import { TournamentNotFoundError } from '../../tournaments/errors';
import type { IdGeneratorPort } from '../../tournaments/ports/security-ports';
import { clearPoolsOfBrackets } from './player-use-cases';

export interface PlayerImportResult {
  readonly createdPlayerCount: number;
  readonly registrationCount: number;
}

export interface ImportPlayersDependencies {
  readonly unitOfWork: TournamentUnitOfWorkPort;
  readonly idGenerator: IdGeneratorPort;
}

/**
 * Importe des lignes d'inscription (issues d'un fichier ou d'un export de formulaire) : tout ou rien.
 * Lève `PlayerImportRejectedError` avec les erreurs par ligne du fichier d'origine ; les conflits de politique
 * multi-tableaux sont acceptés si `shouldForcePolicyConflicts`.
 */
export function importPlayers(
  dependencies: ImportPlayersDependencies,
  tournamentId: string,
  rows: readonly PlayerImportRow[],
  shouldForcePolicyConflicts: boolean,
): Promise<PlayerImportResult> {
  return dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    const plan = await planImport(repositories, tournamentId, rows, shouldForcePolicyConflicts);
    if (plan.errors.length > 0) {
      throw new PlayerImportRejectedError(plan.errors, plan.hasOnlyForceableErrors);
    }
    const players = plan.players.map((planned) => ({
      id: dependencies.idGenerator.generate(),
      firstName: planned.firstName,
      lastName: planned.lastName,
      rating: planned.rating,
      bracketIds: planned.bracketIds,
    }));
    await persistPlayers(repositories, tournamentId, players);
    return summarize(players);
  });
}

async function planImport(
  repositories: CompetitionRepositories,
  tournamentId: string,
  rows: readonly PlayerImportRow[],
  shouldForcePolicyConflicts: boolean,
): Promise<PlayerImportPlan> {
  const tournament = await repositories.tournaments.findById(tournamentId);
  if (tournament === undefined) {
    throw new TournamentNotFoundError(tournamentId);
  }
  const existingPlayers = await repositories.players.listByTournament(tournamentId);
  return planPlayerImport(rows, {
    policy: tournament.multiBracketPolicy,
    brackets: await repositories.brackets.listByTournament(tournamentId),
    existingPlayerKeys: new Set(
      existingPlayers.map((player) => buildPlayerKey(player.firstName, player.lastName)),
    ),
    shouldForcePolicyConflicts,
  });
}

async function persistPlayers(
  repositories: CompetitionRepositories,
  tournamentId: string,
  players: readonly NewPlayerWithRegistrations[],
): Promise<void> {
  await repositories.players.createManyWithRegistrations(tournamentId, players);
  const touchedBracketIds = [...new Set(players.flatMap((player) => player.bracketIds))];
  await clearPoolsOfBrackets(repositories, tournamentId, touchedBracketIds);
}

function summarize(players: readonly NewPlayerWithRegistrations[]): PlayerImportResult {
  return {
    createdPlayerCount: players.length,
    registrationCount: players.reduce((total, player) => total + player.bracketIds.length, 0),
  };
}
