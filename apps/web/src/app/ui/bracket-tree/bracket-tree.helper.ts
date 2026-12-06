import type { BracketTree, BracketTreeNode, PlaceRangeResponse, TreeMatch } from '@tablo/contracts';

export interface TreeColumn {
  readonly roundOrder: number;
  readonly title: string;
  readonly nodes: readonly BracketTreeNode[];
  readonly isPairedWithNextColumn: boolean;
}

export interface RankingGroup {
  readonly groupKey: string;
  readonly title: string;
  readonly nodes: readonly BracketTreeNode[];
}

export interface TreePlayerRow {
  readonly name: string;
  readonly isUnknown: boolean;
  readonly isWinner: boolean;
  readonly isForfeited: boolean;
}

export interface MatchCard {
  readonly node: BracketTreeNode;
  readonly rows: readonly [TreePlayerRow, TreePlayerRow];
  readonly scoreLabel: string | null;
  readonly stateLabel: string;
  readonly stakeLabel: string | null;
  readonly ariaLabel: string;
}

const UNKNOWN_PLAYER_LABEL = 'À déterminer';

/** Libellé ordinal d'une place : « 1re », « 2e ». */
export function formatPlace(place: number): string {
  return place === 1 ? '1re' : `${place}e`;
}

/** « 3e place » pour une place unique, « 3e–4e places » pour des ex-æquo. */
export function describePlaceRange(range: PlaceRangeResponse): string {
  return range.from === range.to
    ? `${formatPlace(range.from)} place`
    : `${formatPlace(range.from)}–${formatPlace(range.to)} places`;
}

/** « pour la 3e place » : enjeu du vainqueur, absent quand le match ne décide aucune place. */
export function describeStake(node: BracketTreeNode): string | null {
  const places = node.winnerPlaces;
  if (places === null) {
    return null;
  }
  return `pour ${places.from === places.to ? 'la' : 'les'} ${describePlaceRange(places)}`;
}

function isMainChain(tree: BracketTree, node: BracketTreeNode): boolean {
  return node.groupKey === tree.tree;
}

/** Colonnes de la chaîne principale, triées par tour (le barrage, tour 0, en premier). */
export function groupTreeColumns(tree: BracketTree): readonly TreeColumn[] {
  const nodesByRound = new Map<number, BracketTreeNode[]>();
  for (const node of tree.nodes.filter((candidate) => isMainChain(tree, candidate))) {
    nodesByRound.set(node.roundOrder, [...(nodesByRound.get(node.roundOrder) ?? []), node]);
  }
  const rounds = [...nodesByRound.entries()].sort(([first], [second]) => first - second);
  return rounds.map(([roundOrder, nodes], index) => ({
    roundOrder,
    title: nodes[0]?.roundName ?? '',
    nodes: [...nodes].sort((first, second) => first.position - second.position),
    isPairedWithNextColumn: rounds[index + 1]?.[1].length === nodes.length / 2,
  }));
}

/** Sous-groupes de classement (tableau intégral), dans l'ordre d'apparition. */
export function groupRankingGroups(tree: BracketTree): readonly RankingGroup[] {
  const groups = new Map<string, BracketTreeNode[]>();
  for (const node of tree.nodes.filter((candidate) => !isMainChain(tree, candidate))) {
    groups.set(node.groupKey, [...(groups.get(node.groupKey) ?? []), node]);
  }
  return [...groups.entries()].map(([groupKey, nodes]) => ({
    groupKey,
    title: nodes.find((node) => node.groupTitle !== null)?.groupTitle ?? nodes[0]?.roundName ?? '',
    nodes,
  }));
}

/** Nombre de lignes de la colonne la plus fournie de la chaîne principale. */
export function countTallestColumn(columns: readonly TreeColumn[]): number {
  return Math.max(0, ...columns.map((column) => column.nodes.length));
}

export function countSetsWon(match: TreeMatch): { player1: number; player2: number } {
  const sets = match.sets ?? [];
  return {
    player1: sets.filter((set) => set.player1Points > set.player2Points).length,
    player2: sets.filter((set) => set.player2Points > set.player1Points).length,
  };
}

export function describeTreeMatchState(match: TreeMatch): string {
  switch (match.status) {
    case 'EN_COURS':
      return match.tableNumber === null ? 'En cours' : `En cours · Table ${match.tableNumber}`;
    case 'A_VALIDER':
      return 'Score en validation';
    case 'PRET':
      return match.tableNumber === null ? 'À jouer' : `Table ${match.tableNumber}`;
    case 'TERMINE':
      return match.forfeitedPlayerId === null ? 'Terminé' : 'Forfait';
    default:
      return 'En attente';
  }
}

function buildPlayerRow(
  player: TreeMatch['player1'],
  slotLabel: string | null,
  match: TreeMatch,
): TreePlayerRow {
  return {
    name: player?.displayName ?? slotLabel ?? UNKNOWN_PLAYER_LABEL,
    isUnknown: player === null,
    isWinner: player !== null && player.id === match.winnerId,
    isForfeited: player !== null && player.id === match.forfeitedPlayerId,
  };
}

function buildScoreLabel(match: TreeMatch): string | null {
  if (match.sets === null || match.sets.length === 0) {
    return null;
  }
  const { player1, player2 } = countSetsWon(match);
  return `${player1} – ${player2}`;
}

function buildAriaLabel(card: Omit<MatchCard, 'ariaLabel'>): string {
  const [first, second] = card.rows;
  const winner = card.rows.find((row) => row.isWinner);
  return [
    `${card.node.roundName}, ${card.node.matchLabel} : ${first.name} contre ${second.name}`,
    card.stateLabel,
    card.scoreLabel === null ? null : `score ${card.scoreLabel}`,
    winner === undefined ? null : `vainqueur ${winner.name}`,
    card.stakeLabel,
  ]
    .filter((part): part is string => part !== null)
    .join(', ');
}

export function buildMatchCard(node: BracketTreeNode): MatchCard {
  const { match } = node;
  const cardWithoutLabel = {
    node,
    rows: [
      buildPlayerRow(match.player1, node.slot1Label, match),
      buildPlayerRow(match.player2, node.slot2Label, match),
    ] as const,
    scoreLabel: buildScoreLabel(match),
    stateLabel: describeTreeMatchState(match),
    stakeLabel: describeStake(node),
  };
  return { ...cardWithoutLabel, ariaLabel: buildAriaLabel(cardWithoutLabel) };
}

export function describeTreeTitle(tree: BracketTree): string {
  return tree.tree === 'MAIN' ? 'Tableau principal' : 'Consolante';
}
