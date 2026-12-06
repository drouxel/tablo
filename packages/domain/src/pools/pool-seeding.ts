import { computePoolSizes, type TargetPoolSize } from './pool-sizing';

export type RandomNumberSource = () => number;

export interface SeedablePlayer {
  readonly id: string;
  readonly rating?: number;
}

export interface PoolDraft {
  readonly name: string;
  readonly playerIds: readonly string[];
}

export class PoolGenerationError extends Error {
  constructor(readonly playerCount: number) {
    super(`No valid pool distribution for ${playerCount} players`);
  }
}

export type PoolAdjustmentErrorCode =
  | 'PLAYER_NOT_FOUND'
  | 'TARGET_POOL_NOT_FOUND'
  | 'PLAYER_ALREADY_IN_TARGET_POOL'
  | 'SOURCE_POOL_TOO_SMALL';

export class PoolAdjustmentError extends Error {
  constructor(readonly code: PoolAdjustmentErrorCode) {
    super(`Pool adjustment rejected: ${code}`);
  }
}

const MIN_PLAYERS_LEFT_IN_SOURCE_POOL = 2;
const DEFAULT_RATING = 0;
const LETTER_COUNT = 26;

/**
 * Ordonne les joueurs par niveau décroissant (niveau absent = 0). L'ordre des joueurs de même niveau
 * est tiré au hasard, donc aléatoire quand aucun niveau n'est renseigné.
 */
export function orderPlayersBySeed(
  players: readonly SeedablePlayer[],
  random: RandomNumberSource,
): string[] {
  return shuffle(players, random)
    .sort((first, second) => ratingOf(second) - ratingOf(first))
    .map((player) => player.id);
}

/**
 * Distribue des joueurs déjà ordonnés par tête de série en serpentin dans des poules de tailles données
 * (1re poule, 2e, ..., puis sens inverse), en sautant les poules déjà complètes.
 */
export function distributeInSerpentine(
  orderedPlayerIds: readonly string[],
  poolSizes: readonly number[],
): string[][] {
  const pools: string[][] = poolSizes.map(() => []);
  let round = 0;
  let assignedCount = 0;
  while (assignedCount < orderedPlayerIds.length) {
    for (const poolIndex of poolIndexesForRound(poolSizes.length, round)) {
      const pool = pools[poolIndex] as string[];
      if (
        assignedCount < orderedPlayerIds.length &&
        pool.length < (poolSizes[poolIndex] as number)
      ) {
        pool.push(orderedPlayerIds[assignedCount] as string);
        assignedCount += 1;
      }
    }
    round += 1;
  }
  return pools;
}

/**
 * Génère les poules d'un tableau : tailles équilibrées, têtes de série réparties en serpentin.
 * Lève `PoolGenerationError` quand aucune répartition en poules de 3 ou 4 n'existe.
 */
export function generatePools(
  players: readonly SeedablePlayer[],
  targetPoolSize: TargetPoolSize,
  random: RandomNumberSource,
): PoolDraft[] {
  const poolSizes = computePoolSizes(players.length, targetPoolSize);
  if (poolSizes === null) {
    throw new PoolGenerationError(players.length);
  }
  const seededPlayerIds = orderPlayersBySeed(players, random);
  return distributeInSerpentine(seededPlayerIds, poolSizes).map((playerIds, index) => ({
    name: poolNameFromIndex(index),
    playerIds,
  }));
}

/** Retourne le nom de la poule d'index donné : A, B, ..., Z, AA, AB, ... */
export function poolNameFromIndex(poolIndex: number): string {
  let name = '';
  let remaining = poolIndex + 1;
  while (remaining > 0) {
    const letterIndex = (remaining - 1) % LETTER_COUNT;
    name = String.fromCharCode('A'.charCodeAt(0) + letterIndex) + name;
    remaining = Math.floor((remaining - 1) / LETTER_COUNT);
  }
  return name;
}

/**
 * Déplace un joueur vers une autre poule. Les joueurs de la poule d'arrivée restent ordonnés
 * selon `seedOrder`. Lève `PoolAdjustmentError` si le déplacement est impossible.
 */
export function movePlayerBetweenPools(
  pools: readonly PoolDraft[],
  playerId: string,
  targetPoolName: string,
  seedOrder: readonly string[],
): PoolDraft[] {
  const rejection = findPoolMoveRejection(pools, playerId, targetPoolName);
  if (rejection !== null) {
    throw new PoolAdjustmentError(rejection);
  }
  const sourcePool = pools.find((pool) => pool.playerIds.includes(playerId));
  const targetPool = pools.find((pool) => pool.name === targetPoolName);
  return pools.map((pool) => {
    if (pool === sourcePool) {
      return { ...pool, playerIds: pool.playerIds.filter((id) => id !== playerId) };
    }
    if (pool === targetPool) {
      return { ...pool, playerIds: sortBySeed([...pool.playerIds, playerId], seedOrder) };
    }
    return pool;
  });
}

/**
 * Retourne le motif de refus d'un déplacement de joueur entre poules, ou `null` s'il est possible.
 */
export function findPoolMoveRejection(
  pools: readonly PoolDraft[],
  playerId: string,
  targetPoolName: string,
): PoolAdjustmentErrorCode | null {
  const sourcePool = pools.find((pool) => pool.playerIds.includes(playerId));
  const targetPool = pools.find((pool) => pool.name === targetPoolName);
  if (sourcePool === undefined) {
    return 'PLAYER_NOT_FOUND';
  }
  if (targetPool === undefined) {
    return 'TARGET_POOL_NOT_FOUND';
  }
  if (sourcePool === targetPool) {
    return 'PLAYER_ALREADY_IN_TARGET_POOL';
  }
  return sourcePool.playerIds.length <= MIN_PLAYERS_LEFT_IN_SOURCE_POOL
    ? 'SOURCE_POOL_TOO_SMALL'
    : null;
}

function sortBySeed(playerIds: string[], seedOrder: readonly string[]): string[] {
  return playerIds.sort((first, second) => seedOrder.indexOf(first) - seedOrder.indexOf(second));
}

function poolIndexesForRound(poolCount: number, round: number): number[] {
  const forwardIndexes = Array.from({ length: poolCount }, (_unused, index) => index);
  return round % 2 === 0 ? forwardIndexes : forwardIndexes.reverse();
}

function ratingOf(player: SeedablePlayer): number {
  return player.rating ?? DEFAULT_RATING;
}

function shuffle<Item>(items: readonly Item[], random: RandomNumberSource): Item[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex] as Item, shuffled[index] as Item];
  }
  return shuffled;
}
