import {
  buildBracketNameKey,
  findBracketConfigurationViolations,
  type BracketConfiguration,
} from '@tablo/domain';
import {
  BracketNameAlreadyUsedError,
  BracketNotFoundError,
  InvalidBracketConfigurationError,
} from '../errors';
import type {
  BracketRecord,
  CompetitionRepositories,
  MatchRecord,
  PoolRecord,
  TournamentUnitOfWorkPort,
} from '../ports/competition-ports';
import type { IdGeneratorPort } from '../../tournaments/ports/security-ports';
import { requireDraftBracket } from './registration-use-cases';

export interface BracketDetail {
  readonly bracket: BracketRecord;
  readonly pools: readonly PoolRecord[];
  readonly matches: readonly MatchRecord[];
}

export interface BracketUseCaseDependencies {
  readonly unitOfWork: TournamentUnitOfWorkPort;
  readonly idGenerator: IdGeneratorPort;
}

/** Retourne les tableaux du tournoi avec leur nombre d'inscrits. */
export function listBrackets(
  repositories: CompetitionRepositories,
  tournamentId: string,
): Promise<BracketRecord[]> {
  return repositories.brackets.listByTournament(tournamentId);
}

/** Retourne un tableau avec ses poules et ses matchs. */
export async function getBracketDetail(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracketId: string,
): Promise<BracketDetail> {
  const bracket = await repositories.brackets.findById(tournamentId, bracketId);
  if (bracket === undefined) {
    throw new BracketNotFoundError(bracketId);
  }
  return {
    bracket,
    pools: await repositories.pools.listByBracket(tournamentId, bracketId),
    matches: (await repositories.matches.listByBracket(tournamentId, bracketId)).filter(
      (match) => match.phase === 'POOL',
    ),
  };
}

/** Crée un tableau en brouillon avec un nom unique dans le tournoi. */
export async function createBracket(
  dependencies: BracketUseCaseDependencies,
  tournamentId: string,
  configuration: BracketConfiguration,
): Promise<BracketRecord> {
  const normalizedConfiguration = normalizeValidConfiguration(configuration);
  const bracketId = dependencies.idGenerator.generate();
  return dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    await assertNameAvailable(repositories, tournamentId, normalizedConfiguration.name, null);
    await repositories.brackets.create(tournamentId, bracketId, normalizedConfiguration);
    return requireBracket(repositories, tournamentId, bracketId);
  });
}

/** Modifie la configuration d'un tableau en brouillon ; les poules générées sont supprimées. */
export async function updateBracket(
  dependencies: Pick<BracketUseCaseDependencies, 'unitOfWork'>,
  tournamentId: string,
  bracketId: string,
  configuration: BracketConfiguration,
): Promise<BracketRecord> {
  const normalizedConfiguration = normalizeValidConfiguration(configuration);
  return dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    await requireDraftBracket(repositories, tournamentId, bracketId);
    await assertNameAvailable(repositories, tournamentId, normalizedConfiguration.name, bracketId);
    await repositories.brackets.update(tournamentId, bracketId, normalizedConfiguration);
    await repositories.pools.replacePools(tournamentId, bracketId, []);
    return requireBracket(repositories, tournamentId, bracketId);
  });
}

/** Supprime un tableau en brouillon avec ses inscriptions, poules et matchs. */
export function deleteBracket(
  dependencies: Pick<BracketUseCaseDependencies, 'unitOfWork'>,
  tournamentId: string,
  bracketId: string,
): Promise<void> {
  return dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    await requireDraftBracket(repositories, tournamentId, bracketId);
    await repositories.brackets.delete(tournamentId, bracketId);
  });
}

async function requireBracket(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracketId: string,
): Promise<BracketRecord> {
  const bracket = await repositories.brackets.findById(tournamentId, bracketId);
  if (bracket === undefined) {
    throw new BracketNotFoundError(bracketId);
  }
  return bracket;
}

async function assertNameAvailable(
  repositories: CompetitionRepositories,
  tournamentId: string,
  name: string,
  ownBracketId: string | null,
): Promise<void> {
  const nameKey = buildBracketNameKey(name);
  const brackets = await repositories.brackets.listByTournament(tournamentId);
  const isNameTaken = brackets.some(
    (bracket) => bracket.id !== ownBracketId && buildBracketNameKey(bracket.name) === nameKey,
  );
  if (isNameTaken) {
    throw new BracketNameAlreadyUsedError(name);
  }
}

function normalizeValidConfiguration(configuration: BracketConfiguration): BracketConfiguration {
  const violations = findBracketConfigurationViolations(configuration);
  if (violations.length > 0) {
    throw new InvalidBracketConfigurationError(violations);
  }
  return {
    ...configuration,
    name: configuration.name.trim().replace(/\s+/g, ' '),
    exclusiveGroup: configuration.exclusiveGroup?.trim() ?? null,
  };
}
