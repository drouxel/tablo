export type TargetPoolSize = 3 | 4;

export const MIN_POOL_SIZE = 3;
export const MAX_POOL_SIZE = 4;

/**
 * Répartit les joueurs en poules de 3 ou 4 en choisissant le nombre de poules par défaut ou par excès
 * (`⌊M/K⌋` ou `⌈M/K⌉`) pour qu'aucune poule ne compte moins de 3 ni plus de 4 joueurs.
 * Retourne les tailles de poule, les plus grandes d'abord, ou `null` si aucune répartition n'existe.
 */
export function computePoolSizes(
  playerCount: number,
  targetPoolSize: TargetPoolSize,
): number[] | null {
  const candidatePoolCounts = new Set([
    Math.floor(playerCount / targetPoolSize),
    Math.ceil(playerCount / targetPoolSize),
  ]);
  for (const poolCount of candidatePoolCounts) {
    const poolSizes = spreadEvenly(playerCount, poolCount);
    if (poolSizes.length > 0 && poolSizes.every(isAllowedPoolSize)) {
      return poolSizes;
    }
  }
  return null;
}

function spreadEvenly(playerCount: number, poolCount: number): number[] {
  if (poolCount < 1) {
    return [];
  }
  const baseSize = Math.floor(playerCount / poolCount);
  const poolCountWithExtraPlayer = playerCount % poolCount;
  return Array.from({ length: poolCount }, (_unused, index) =>
    index < poolCountWithExtraPlayer ? baseSize + 1 : baseSize,
  );
}

function isAllowedPoolSize(poolSize: number): boolean {
  return poolSize >= MIN_POOL_SIZE && poolSize <= MAX_POOL_SIZE;
}
