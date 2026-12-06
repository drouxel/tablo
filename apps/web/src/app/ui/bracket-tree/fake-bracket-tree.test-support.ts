import type { BracketTree, BracketTreeNode, TreeMatch } from '@tablo/contracts';

const ID_PREFIX = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f';
const ROUND_NAMES: Readonly<Record<number, string>> = {
  1: 'Finale',
  2: 'Demi-finales',
  4: 'Quarts de finale',
  8: 'Huitièmes de finale',
};

export function buildFakePlayer(index: number): { id: string; displayName: string } {
  return { id: `${ID_PREFIX}${String(9000 + index)}`, displayName: `Joueur ${index}` };
}

export function buildFakeTreeMatch(overrides: Partial<TreeMatch> = {}): TreeMatch {
  return {
    matchId: `${ID_PREFIX}8001`,
    status: 'EN_ATTENTE',
    tableNumber: null,
    player1: null,
    player2: null,
    sets: null,
    winnerId: null,
    forfeitedPlayerId: null,
    ...overrides,
  };
}

export function buildFakeTreeNode(overrides: Partial<BracketTreeNode> = {}): BracketTreeNode {
  return {
    key: 'MAIN-1-1',
    groupKey: 'MAIN',
    groupTitle: null,
    roundName: 'Finale',
    matchLabel: 'Finale',
    roundOrder: 1,
    position: 1,
    slot1Label: null,
    slot2Label: null,
    winnerPlaces: null,
    loserPlaces: null,
    match: buildFakeTreeMatch(),
    ...overrides,
  };
}

function buildRound(
  matchCount: number,
  roundOrder: number,
  roundName: string,
  firstPlayerIndex: number | null,
  tree: BracketTree['tree'],
): BracketTreeNode[] {
  return Array.from({ length: matchCount }, (_unused, index) => {
    const playerIndex = firstPlayerIndex === null ? null : firstPlayerIndex + index * 2;
    return buildFakeTreeNode({
      key: `${tree}-${roundOrder}-${index + 1}`,
      groupKey: tree,
      roundName,
      matchLabel: `${roundName} ${index + 1}`,
      roundOrder,
      position: index + 1,
      slot1Label: `Vainqueur ${roundName} ${index * 2 + 1}`,
      slot2Label: `Vainqueur ${roundName} ${index * 2 + 2}`,
      match: buildFakeTreeMatch({
        matchId: `${ID_PREFIX}${String(7000 + roundOrder * 100 + index)}`,
        player1: playerIndex === null ? null : buildFakePlayer(playerIndex),
        player2: playerIndex === null ? null : buildFakePlayer(playerIndex + 1),
        status: playerIndex === null ? 'EN_ATTENTE' : 'PRET',
      }),
    });
  });
}

/** Arbre principal : barrages éventuels (tour 0) puis tours à élimination directe. */
export function buildFakeBracketTree(
  entrantCount: number,
  overrides: Partial<BracketTree> = {},
): BracketTree {
  const tree = overrides.tree ?? 'MAIN';
  const lowerPowerOfTwo = 2 ** Math.floor(Math.log2(entrantCount));
  const barrageCount = entrantCount - lowerPowerOfTwo;
  const nodes: BracketTreeNode[] = [];
  if (barrageCount > 0) {
    nodes.push(...buildRound(barrageCount, 0, 'Barrage', 1, tree));
  }
  for (let size = lowerPowerOfTwo / 2; size >= 1; size /= 2) {
    const isFirstRound = size === lowerPowerOfTwo / 2;
    const firstPlayerIndex = isFirstRound && barrageCount === 0 ? 1 : null;
    const roundOrder = Math.log2(lowerPowerOfTwo / size);
    nodes.push(...buildRound(size, roundOrder, ROUND_NAMES[size] ?? '', firstPlayerIndex, tree));
  }
  return {
    tree,
    hasFullRanking: false,
    entrantCount,
    isComplete: false,
    nodes,
    ...overrides,
  };
}

export function buildFakeRankingGroup(
  tree: BracketTree['tree'],
  groupKey: string,
  groupTitle: string,
  matchCount: number,
  firstPlace: number,
): BracketTreeNode[] {
  return Array.from({ length: matchCount }, (_unused, index) =>
    buildFakeTreeNode({
      key: `${groupKey}-${index + 1}`,
      groupKey: `${tree}/${groupKey}`,
      groupTitle,
      roundName: groupTitle,
      matchLabel: `${groupTitle} ${index + 1}`,
      roundOrder: 10 + index,
      position: index + 1,
      slot1Label: 'Perdant Demi-finale 1',
      slot2Label: 'Perdant Demi-finale 2',
      winnerPlaces: { from: firstPlace, to: firstPlace },
      loserPlaces: { from: firstPlace + 1, to: firstPlace + 1 },
    }),
  );
}
