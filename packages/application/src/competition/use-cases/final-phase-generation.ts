import {
  buildKnockoutStructure,
  resolveKnockout,
  type KnockoutEntrant,
  type KnockoutNode,
  type ResolvedKnockoutNode,
} from '@tablo/domain';
import type { IdGeneratorPort } from '../../tournaments/ports/security-ports';
import type {
  BracketRecord,
  CompetitionRepositories,
  KnockoutEntrantRecord,
  NewTreeMatch,
} from '../ports/competition-ports';
import { hasFullRanking, type KnockoutTree } from './knockout-trees';

/** Crée les matchs d'un arbre (joueurs directs connus, autres matchs en attente) et enregistre ses engagés. */
export async function createKnockoutTree(
  repositories: CompetitionRepositories,
  idGenerator: IdGeneratorPort,
  tournamentId: string,
  bracket: BracketRecord,
  tree: KnockoutTree,
  entrants: readonly KnockoutEntrant[],
): Promise<void> {
  const structure = buildKnockoutStructure({
    tree,
    entrantCount: entrants.length,
    hasFullRanking: hasFullRanking(bracket, tree),
  });
  const resolved = resolveKnockout(
    structure,
    entrants.map((entrant) => entrant.playerId),
    new Map(),
  );
  const matches = structure.nodes.map((node, index) =>
    toNewTreeMatch(node, resolved, tree, index + 1, idGenerator.generate()),
  );
  await repositories.matches.insertTreeMatches(tournamentId, bracket.id, matches);
}

function toNewTreeMatch(
  node: KnockoutNode,
  resolved: readonly ResolvedKnockoutNode[],
  tree: KnockoutTree,
  position: number,
  id: string,
): NewTreeMatch {
  const resolvedNode = resolved.find(
    (candidate) => candidate.key === node.key,
  ) as ResolvedKnockoutNode;
  return {
    id,
    phase: tree,
    nodeKey: node.key,
    roundName: roundNameOf(tree, node),
    position,
    player1Id: resolvedNode.player1Id,
    player2Id: resolvedNode.player2Id,
    status: resolvedNode.status,
  };
}

/** Enregistre les engagés des arbres d'un tableau (les engagés précédents sont remplacés). */
export function saveKnockoutEntrants(
  repositories: CompetitionRepositories,
  tournamentId: string,
  bracketId: string,
  entrantsByTree: ReadonlyMap<KnockoutTree, readonly KnockoutEntrant[]>,
): Promise<void> {
  const records = [...entrantsByTree].flatMap(([tree, entrants]) =>
    entrants.map((entrant, seedIndex): KnockoutEntrantRecord => ({
      tree,
      seedIndex,
      playerId: entrant.playerId,
      poolId: entrant.poolId,
    })),
  );
  return repositories.knockoutEntrants.replace(tournamentId, bracketId, records);
}

function roundNameOf(tree: KnockoutTree, node: KnockoutNode): string {
  return tree === 'CONSOLATION' ? `Consolante · ${node.matchLabel}` : node.matchLabel;
}
