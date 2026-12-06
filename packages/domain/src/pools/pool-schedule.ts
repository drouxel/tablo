export interface PoolFixture {
  readonly player1Id: string;
  readonly player2Id: string;
}

type PositionPair = readonly [number, number];

const SCHEDULE_FOR_THREE_PLAYERS: readonly PositionPair[] = [
  [1, 3],
  [2, 3],
  [1, 2],
];

const SCHEDULE_FOR_FOUR_PLAYERS: readonly PositionPair[] = [
  [1, 4],
  [2, 3],
  [1, 3],
  [2, 4],
  [1, 2],
  [3, 4],
];

/**
 * Retourne l'ordre des matchs d'une poule à partir des joueurs classés par tête de série.
 * Poule de 3 : 1-3, 2-3, 1-2. Poule de 4 : 1-4, 2-3, 1-3, 2-4, 1-2, 3-4.
 * Les autres tailles suivent la méthode des tables tournantes (chaque joueur rencontre une fois chaque autre).
 */
export function buildPoolMatchSchedule(playerIds: readonly string[]): PoolFixture[] {
  return positionPairsFor(playerIds.length).map(([firstPosition, secondPosition]) => ({
    player1Id: playerIds[firstPosition - 1] as string,
    player2Id: playerIds[secondPosition - 1] as string,
  }));
}

function positionPairsFor(playerCount: number): PositionPair[] {
  if (playerCount === 3) {
    return [...SCHEDULE_FOR_THREE_PLAYERS];
  }
  if (playerCount === 4) {
    return [...SCHEDULE_FOR_FOUR_PLAYERS];
  }
  return buildRoundRobinPairs(playerCount);
}

function buildRoundRobinPairs(playerCount: number): PositionPair[] {
  if (playerCount < 2) {
    return [];
  }
  const positions = Array.from({ length: playerCount }, (_unused, index) => index + 1);
  const hasBye = playerCount % 2 === 1;
  const rotating: (number | null)[] = hasBye ? [...positions, null] : positions;
  const roundCount = rotating.length - 1;
  return Array.from({ length: roundCount }, () => {
    const roundPairs = pairFirstWithLast(rotating);
    rotateKeepingFirstFixed(rotating);
    return roundPairs;
  }).flat();
}

function pairFirstWithLast(positions: readonly (number | null)[]): PositionPair[] {
  const pairs: PositionPair[] = [];
  const lastIndex = positions.length - 1;
  for (let index = 0; index < positions.length / 2; index += 1) {
    const first = positions[index];
    const second = positions[lastIndex - index];
    if (first !== null && first !== undefined && second !== null && second !== undefined) {
      pairs.push([Math.min(first, second), Math.max(first, second)]);
    }
  }
  return pairs;
}

function rotateKeepingFirstFixed(positions: (number | null)[]): void {
  const last = positions.pop() as number | null;
  positions.splice(1, 0, last);
}
