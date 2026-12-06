import { findRegistrationConflict } from '@tablo/domain';
import {
  AlreadyRegisteredError,
  BracketNotEditableError,
  BracketNotFoundError,
  NotRegisteredError,
  RegistrationPolicyConflictError,
} from '../errors';
import type {
  BracketRecord,
  CompetitionRepositories,
  PlayerRecord,
  TournamentUnitOfWorkPort,
} from '../ports/competition-ports';
import { TournamentNotFoundError } from '../../tournaments/errors';
import { clearPoolsOfBrackets, requirePlayer } from './player-use-cases';

export interface RegistrationDependencies {
  readonly unitOfWork: TournamentUnitOfWorkPort;
}

/**
 * Inscrit un joueur à un tableau encore en brouillon. La politique multi-tableaux est vérifiée :
 * un conflit lève `RegistrationPolicyConflictError` sauf si `shouldForce` est vrai.
 * Les poules déjà générées du tableau sont supprimées et doivent être régénérées.
 */
export function registerPlayer(
  dependencies: RegistrationDependencies,
  tournamentId: string,
  playerId: string,
  bracketId: string,
  shouldForce: boolean,
): Promise<PlayerRecord> {
  return dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    const player = await requirePlayer(repositories, tournamentId, playerId);
    const bracket = await requireDraftBracket(repositories, tournamentId, bracketId);
    if (player.bracketIds.includes(bracketId)) {
      throw new AlreadyRegisteredError();
    }
    if (!shouldForce) {
      await assertPolicyAllows(repositories, tournamentId, player, bracket);
    }
    await repositories.registrations.add(tournamentId, playerId, bracketId);
    await clearPoolsOfBrackets(repositories, tournamentId, [bracketId]);
    return requirePlayer(repositories, tournamentId, playerId);
  });
}

/** Retire l'inscription d'un joueur à un tableau encore en brouillon et supprime les poules générées. */
export function unregisterPlayer(
  dependencies: RegistrationDependencies,
  tournamentId: string,
  playerId: string,
  bracketId: string,
): Promise<PlayerRecord> {
  return dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    const player = await requirePlayer(repositories, tournamentId, playerId);
    await requireDraftBracket(repositories, tournamentId, bracketId);
    if (!player.bracketIds.includes(bracketId)) {
      throw new NotRegisteredError();
    }
    await repositories.registrations.remove(tournamentId, playerId, bracketId);
    await clearPoolsOfBrackets(repositories, tournamentId, [bracketId]);
    return requirePlayer(repositories, tournamentId, playerId);
  });
}

export async function requireDraftBracket(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracketId: string,
): Promise<BracketRecord> {
  const bracket = await repositories.brackets.findById(tournamentId, bracketId);
  if (bracket === undefined) {
    throw new BracketNotFoundError(bracketId);
  }
  if (bracket.status !== 'BROUILLON') {
    throw new BracketNotEditableError(bracketId);
  }
  return bracket;
}

async function assertPolicyAllows(
  repositories: CompetitionRepositories,
  tournamentId: string,
  player: PlayerRecord,
  bracketToJoin: BracketRecord,
): Promise<void> {
  const tournament = await repositories.tournaments.findById(tournamentId);
  if (tournament === undefined) {
    throw new TournamentNotFoundError(tournamentId);
  }
  const brackets = await repositories.brackets.listByTournament(tournamentId);
  const currentBrackets = brackets.filter((bracket) => player.bracketIds.includes(bracket.id));
  const conflict = findRegistrationConflict(
    tournament.multiBracketPolicy,
    currentBrackets,
    bracketToJoin,
  );
  if (conflict !== null) {
    throw new RegistrationPolicyConflictError(conflict);
  }
}
