import { findPlayerViolations, normalizePersonName, type PlayerIdentity } from '@tablo/domain';
import { InvalidPlayerError, PlayerInStartedBracketError, PlayerNotFoundError } from '../errors';
import type {
  CompetitionRepositories,
  PlayerRecord,
  TournamentUnitOfWorkPort,
} from '../ports/competition-ports';
import type { IdGeneratorPort } from '../../tournaments/ports/security-ports';

export interface PlayerInput {
  readonly firstName: string;
  readonly lastName: string;
  readonly rating?: number | undefined;
}

export interface PlayerUseCaseDependencies {
  readonly unitOfWork: TournamentUnitOfWorkPort;
  readonly idGenerator: IdGeneratorPort;
}

/** Retourne les joueurs du tournoi avec leurs inscriptions. */
export function listPlayers(
  repositories: CompetitionRepositories,
  tournamentId: string,
): Promise<PlayerRecord[]> {
  return repositories.players.listByTournament(tournamentId);
}

/** Crée un joueur au statut `PRESENT` ; un niveau absent vaut 0. */
export async function createPlayer(
  dependencies: PlayerUseCaseDependencies,
  tournamentId: string,
  input: PlayerInput,
): Promise<PlayerRecord> {
  const identity = toValidIdentity(input);
  const playerId = dependencies.idGenerator.generate();
  return dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    await repositories.players.create(tournamentId, { id: playerId, ...identity });
    return requirePlayer(repositories, tournamentId, playerId);
  });
}

/** Modifie le nom, le prénom et le niveau d'un joueur. */
export async function updatePlayer(
  dependencies: PlayerUseCaseDependencies,
  tournamentId: string,
  playerId: string,
  input: PlayerInput,
): Promise<PlayerRecord> {
  const identity = toValidIdentity(input);
  return dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    await requirePlayer(repositories, tournamentId, playerId);
    await repositories.players.updateIdentity(tournamentId, playerId, identity);
    return requirePlayer(repositories, tournamentId, playerId);
  });
}

/** Supprime un joueur et ses inscriptions, sauf s'il est inscrit à un tableau déjà lancé. */
export function deletePlayer(
  dependencies: PlayerUseCaseDependencies,
  tournamentId: string,
  playerId: string,
): Promise<void> {
  return dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    const player = await requirePlayer(repositories, tournamentId, playerId);
    const brackets = await repositories.brackets.listByTournament(tournamentId);
    const isInStartedBracket = brackets.some(
      (bracket) => bracket.status !== 'BROUILLON' && player.bracketIds.includes(bracket.id),
    );
    if (isInStartedBracket) {
      throw new PlayerInStartedBracketError(playerId);
    }
    await clearPoolsOfBrackets(repositories, tournamentId, player.bracketIds);
    await repositories.players.delete(tournamentId, playerId);
  });
}

export async function requirePlayer(
  repositories: CompetitionRepositories,
  tournamentId: string,
  playerId: string,
): Promise<PlayerRecord> {
  const player = await repositories.players.findById(tournamentId, playerId);
  if (player === undefined) {
    throw new PlayerNotFoundError(playerId);
  }
  return player;
}

/** Supprime les poules générées de ces tableaux : elles doivent être régénérées. */
export async function clearPoolsOfBrackets(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracketIds: readonly string[],
): Promise<void> {
  for (const bracketId of bracketIds) {
    await repositories.pools.replacePools(tournamentId, bracketId, []);
  }
}

function toValidIdentity(input: PlayerInput): PlayerIdentity {
  const identity: PlayerIdentity = {
    firstName: normalizePersonName(input.firstName),
    lastName: normalizePersonName(input.lastName),
    rating: input.rating ?? 0,
  };
  const violations = findPlayerViolations(identity);
  if (violations.length > 0) {
    throw new InvalidPlayerError(violations);
  }
  return identity;
}
