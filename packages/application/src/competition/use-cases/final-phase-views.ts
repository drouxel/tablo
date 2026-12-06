import {
  computeKnockoutPlacements,
  computePoolFinalRanking,
  describeSlotSource,
  isKnockoutComplete,
  selectKnockoutQualifiers,
  type KnockoutNode,
  type MatchStatus,
  type PlaceRange,
  type SetScore,
} from '@tablo/domain';
import { BracketNotFoundError } from '../errors';
import {
  loadMatchViewContext,
  toPlayerView,
  type MatchViewContext,
  type PlayerView,
} from '../match-views';
import { rankPoolOfBracket } from '../pool-rankings';
import type {
  BracketRecord,
  CompetitionRepositories,
  MatchRecord,
  PoolRecord,
} from '../ports/competition-ports';
import { loadTreeStates, resolveTree, type KnockoutTree, type TreeState } from './knockout-trees';

export interface TreeMatchView {
  readonly matchId: string;
  readonly status: MatchStatus;
  readonly tableNumber: number | null;
  readonly player1: PlayerView | null;
  readonly player2: PlayerView | null;
  readonly sets: readonly SetScore[] | null;
  readonly winnerId: string | null;
  readonly forfeitedPlayerId: string | null;
}

export interface BracketTreeNodeView {
  readonly key: string;
  readonly groupKey: string;
  readonly groupTitle: string | null;
  readonly roundName: string;
  readonly matchLabel: string;
  readonly roundOrder: number;
  readonly position: number;
  readonly slot1Label: string | null;
  readonly slot2Label: string | null;
  readonly winnerPlaces: PlaceRange | null;
  readonly loserPlaces: PlaceRange | null;
  readonly match: TreeMatchView;
}

export interface BracketTreeView {
  readonly tree: KnockoutTree;
  readonly hasFullRanking: boolean;
  readonly entrantCount: number;
  readonly isComplete: boolean;
  readonly nodes: readonly BracketTreeNodeView[];
}

export interface RankingEntryView {
  readonly playerId: string;
  readonly displayName: string;
  readonly placeFrom: number;
  readonly placeTo: number;
}

export interface RankingSectionView {
  readonly title: string;
  readonly isComplete: boolean;
  readonly entries: readonly RankingEntryView[];
}

export interface BracketRankingView {
  readonly bracketId: string;
  readonly bracketName: string;
  readonly isComplete: boolean;
  readonly sections: readonly RankingSectionView[];
}

const TREE_TITLES: Readonly<Record<KnockoutTree, string>> = {
  MAIN: 'Tableau principal',
  CONSOLATION: 'Consolante',
};

export function toBracketTreeView(tree: TreeState, context: MatchViewContext): BracketTreeView {
  return {
    tree: tree.tree,
    hasFullRanking: tree.structure.hasFullRanking,
    entrantCount: tree.structure.entrantCount,
    isComplete: isKnockoutComplete(tree.structure, resolveTree(tree)),
    nodes: tree.structure.nodes.map((node) => toNodeView(tree, node, context)),
  };
}

function toNodeView(
  tree: TreeState,
  node: KnockoutNode,
  context: MatchViewContext,
): BracketTreeNodeView {
  const match = tree.matchesByKey.get(node.key) as MatchRecord;
  return {
    key: node.key,
    groupKey: node.groupKey,
    groupTitle: node.groupTitle,
    roundName: node.roundName,
    matchLabel: node.matchLabel,
    roundOrder: node.roundOrder,
    position: node.position,
    slot1Label: describeSlotSource(tree.structure, node.slot1),
    slot2Label: describeSlotSource(tree.structure, node.slot2),
    winnerPlaces: node.winnerPlaces,
    loserPlaces: node.loserPlaces,
    match: toTreeMatchView(match, context),
  };
}

function toTreeMatchView(match: MatchRecord, context: MatchViewContext): TreeMatchView {
  const playerOrNull = (playerId: string | null) =>
    playerId === null ? null : toPlayerView(playerId, context);
  return {
    matchId: match.id,
    status: match.status,
    tableNumber: match.tableNumber,
    player1: playerOrNull(match.player1Id),
    player2: playerOrNull(match.player2Id),
    sets: match.sets,
    winnerId: match.winnerId,
    forfeitedPlayerId: match.forfeitedPlayerId,
  };
}

/** Classement d'un tableau : une section par arbre, plus les joueurs éliminés en poule ou le classement de la poule unique. */
export async function getBracketRanking(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracketId: string,
): Promise<BracketRankingView> {
  const context = await loadMatchViewContext(repositories, tournamentId);
  const bracket = context.brackets.get(bracketId);
  if (bracket === undefined) {
    throw new BracketNotFoundError(bracketId);
  }
  const sections = await buildRankingSections(repositories, tournamentId, bracket, context);
  return {
    bracketId,
    bracketName: bracket.name,
    isComplete: sections.length > 0 && sections.every((section) => section.isComplete),
    sections,
  };
}

/** Classements de tous les tableaux lancés du tournoi. */
export async function getTournamentRankings(
  repositories: CompetitionRepositories,
  tournamentId: string,
): Promise<BracketRankingView[]> {
  const brackets = await repositories.brackets.listByTournament(tournamentId);
  const rankings: BracketRankingView[] = [];
  for (const bracket of brackets.filter((candidate) => candidate.status === 'ACTIF')) {
    rankings.push(await getBracketRanking(repositories, tournamentId, bracket.id));
  }
  return rankings;
}

async function buildRankingSections(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracket: BracketRecord,
  context: MatchViewContext,
): Promise<RankingSectionView[]> {
  if (bracket.status !== 'ACTIF') {
    return [];
  }
  if (bracket.format === 'POULE_UNIQUE') {
    return buildSinglePoolSection(repositories, tournamentId, bracket, context);
  }
  const trees = await loadTreeStates(repositories, tournamentId, bracket);
  const sections = trees.map((tree) => buildTreeSection(tree, context));
  const eliminated = await buildEliminatedSection(
    repositories,
    tournamentId,
    bracket,
    trees,
    context,
  );
  return eliminated === undefined ? sections : [...sections, eliminated];
}

async function buildSinglePoolSection(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracket: BracketRecord,
  context: MatchViewContext,
): Promise<RankingSectionView[]> {
  const [pool] = (await repositories.pools.listByBracket(tournamentId, bracket.id)) as [PoolRecord];
  const matches = await repositories.matches.listByBracket(tournamentId, bracket.id);
  const ranking = rankPoolOfBracket(pool, matches);
  const entries = computePoolFinalRanking(ranking).map((entry) =>
    toEntry(entry.playerId, entry.places, context),
  );
  const isComplete = ranking.isPoolComplete && ranking.unresolvedTies.length === 0;
  return [{ title: 'Poule', isComplete, entries }];
}

function buildTreeSection(tree: TreeState, context: MatchViewContext): RankingSectionView {
  const resolved = resolveTree(tree);
  const entries = computeKnockoutPlacements(tree.structure, tree.seededPlayerIds, resolved).map(
    (placement) => toEntry(placement.playerId, placement.places, context),
  );
  return {
    title: TREE_TITLES[tree.tree],
    isComplete: isKnockoutComplete(tree.structure, resolved),
    entries,
  };
}

async function buildEliminatedSection(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracket: BracketRecord,
  trees: readonly TreeState[],
  context: MatchViewContext,
): Promise<RankingSectionView | undefined> {
  if (bracket.poolPhase === null || trees.length === 0) {
    return undefined;
  }
  const { consolation } = await qualifyPoolPlayers(
    repositories,
    tournamentId,
    bracket,
    bracket.poolPhase.qualifiersPerPool,
  );
  const placedIds = new Set(trees.flatMap((tree) => tree.seededPlayerIds));
  const eliminated = consolation.filter((entrant) => !placedIds.has(entrant.playerId));
  if (eliminated.length === 0) {
    return undefined;
  }
  const from = placedIds.size + 1;
  const range = { from, to: from + eliminated.length - 1 };
  return {
    title: 'Non qualifiés',
    isComplete: true,
    entries: eliminated.map((entrant) => toEntry(entrant.playerId, range, context)),
  };
}

async function qualifyPoolPlayers(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracket: BracketRecord,
  qualifiersPerPool: number,
) {
  const pools = await repositories.pools.listByBracket(tournamentId, bracket.id);
  const matches = await repositories.matches.listByBracket(tournamentId, bracket.id);
  return selectKnockoutQualifiers(
    pools.map((pool) => ({
      poolId: pool.id,
      standings: rankPoolOfBracket(pool, matches).standings,
    })),
    qualifiersPerPool,
  );
}

function toEntry(
  playerId: string,
  places: PlaceRange,
  context: MatchViewContext,
): RankingEntryView {
  return {
    playerId,
    displayName: toPlayerView(playerId, context).displayName,
    placeFrom: places.from,
    placeTo: places.to,
  };
}
