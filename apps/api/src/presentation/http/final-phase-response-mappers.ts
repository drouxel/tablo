import type {
  BracketRankingView,
  BracketTreeNodeView,
  BracketTreeView,
  FinalPhaseView,
  PoolRankingView,
  TreeMatchView,
} from '@tablo/application';
import type {
  BracketRanking,
  BracketTree,
  BracketTreeNode,
  FinalPhase,
  PoolRankingResponse,
  TreeMatch,
} from '@tablo/contracts';

function toTreeMatchResponse(match: TreeMatchView): TreeMatch {
  const toPlayer = (player: TreeMatchView['player1']) =>
    player === null ? null : { id: player.id, displayName: player.displayName };
  return {
    ...match,
    player1: toPlayer(match.player1),
    player2: toPlayer(match.player2),
    sets: match.sets === null ? null : match.sets.map((set) => ({ ...set })),
  };
}

function toTreeNodeResponse(node: BracketTreeNodeView): BracketTreeNode {
  return {
    ...node,
    winnerPlaces: node.winnerPlaces === null ? null : { ...node.winnerPlaces },
    loserPlaces: node.loserPlaces === null ? null : { ...node.loserPlaces },
    match: toTreeMatchResponse(node.match),
  };
}

export function toBracketTreeResponse(tree: BracketTreeView): BracketTree {
  return { ...tree, nodes: tree.nodes.map(toTreeNodeResponse) };
}

function toPoolRankingResponse(pool: PoolRankingView): PoolRankingResponse {
  return {
    ...pool,
    standings: pool.standings.map((standing) => ({ ...standing })),
    unresolvedTieGroups: pool.unresolvedTieGroups.map((group) => [...group]),
    tieOrder: [...pool.tieOrder],
  };
}

export function toFinalPhaseResponse(view: FinalPhaseView): FinalPhase {
  return {
    isGenerated: view.isGenerated,
    canGenerate: view.canGenerate,
    blockers: [...view.blockers],
    pools: view.pools.map(toPoolRankingResponse),
    trees: view.trees.map(toBracketTreeResponse),
  };
}

export function toBracketRankingResponse(ranking: BracketRankingView): BracketRanking {
  return {
    ...ranking,
    sections: ranking.sections.map((section) => ({
      ...section,
      entries: section.entries.map((entry) => ({ ...entry })),
    })),
  };
}
