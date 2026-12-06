import {
  buildKnockoutStructure,
  resolveKnockout,
  type KnockoutNodeState,
  type KnockoutStructure,
  type ResolvedKnockoutNode,
} from '@tablo/domain';
import type {
  BracketRecord,
  CompetitionRepositories,
  KnockoutEntrantRecord,
  MatchPhase,
  MatchRecord,
} from '../ports/competition-ports';

export type KnockoutTree = Exclude<MatchPhase, 'POOL'>;

export const KNOCKOUT_TREES: readonly KnockoutTree[] = ['MAIN', 'CONSOLATION'];

export interface TreeState {
  readonly tree: KnockoutTree;
  readonly structure: KnockoutStructure;
  readonly seededPlayerIds: readonly string[];
  readonly matchesByKey: ReadonlyMap<string, MatchRecord>;
}

export function hasFullRanking(bracket: BracketRecord, tree: KnockoutTree): boolean {
  const settings = bracket.poolPhase;
  if (settings === null) {
    return false;
  }
  return tree === 'MAIN' ? settings.hasMainFullRanking : settings.hasConsolationFullRanking;
}

/** Reconstruit l'état des arbres d'un tableau à partir des engagés et des matchs enregistrés. */
export async function loadTreeStates(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracket: BracketRecord,
): Promise<TreeState[]> {
  const entrants = await repositories.knockoutEntrants.listByBracket(tournamentId, bracket.id);
  const matches = await repositories.matches.listByBracket(tournamentId, bracket.id);
  return KNOCKOUT_TREES.flatMap((tree) => {
    const treeEntrants = entrants
      .filter((entrant) => entrant.tree === tree)
      .sort((first, second) => first.seedIndex - second.seedIndex);
    return treeEntrants.length === 0 ? [] : [toTreeState(bracket, tree, treeEntrants, matches)];
  });
}

function toTreeState(
  bracket: BracketRecord,
  tree: KnockoutTree,
  entrants: readonly KnockoutEntrantRecord[],
  matches: readonly MatchRecord[],
): TreeState {
  return {
    tree,
    structure: buildKnockoutStructure({
      tree,
      entrantCount: entrants.length,
      hasFullRanking: hasFullRanking(bracket, tree),
    }),
    seededPlayerIds: entrants.map((entrant) => entrant.playerId),
    matchesByKey: new Map(
      matches
        .filter((match) => match.phase === tree && match.nodeKey !== null)
        .map((match) => [match.nodeKey as string, match]),
    ),
  };
}

export function toNodeStates(
  matchesByKey: ReadonlyMap<string, MatchRecord>,
): Map<string, KnockoutNodeState> {
  return new Map(
    [...matchesByKey].map(([nodeKey, match]) => [
      nodeKey,
      { status: match.status, outcome: outcomeOf(match) },
    ]),
  );
}

export function resolveTree(tree: TreeState): ResolvedKnockoutNode[] {
  return resolveKnockout(tree.structure, tree.seededPlayerIds, toNodeStates(tree.matchesByKey));
}

function outcomeOf(match: MatchRecord): KnockoutNodeState['outcome'] {
  const { status, winnerId, player1Id, player2Id } = match;
  if (status !== 'TERMINE' || winnerId === null || player1Id === null || player2Id === null) {
    return null;
  }
  return { winnerId, loserId: winnerId === player1Id ? player2Id : player1Id };
}
