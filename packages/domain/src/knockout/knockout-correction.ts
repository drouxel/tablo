import { resolveKnockout } from './knockout-resolution';
import type {
  KnockoutCorrectionPlan,
  KnockoutNodeState,
  KnockoutOutcome,
  KnockoutStructure,
  ResolvedKnockoutNode,
} from './knockout-types';

export class InvalidKnockoutCorrectionError extends Error {
  constructor(nodeKey: string) {
    super(`Knockout node ${nodeKey} has no finished result to correct`);
  }
}

const EMPTY_PLAN: KnockoutCorrectionPlan = {
  blockingNodeKeys: [],
  invalidatedNodeKeys: [],
  isConfirmationRequired: false,
};

/**
 * Calcule l'effet du remplacement de l'issue d'un match terminé : un changement de vainqueur
 * invalide en cascade les matchs aval terminés et bloque ceux en cours ou à valider.
 */
export function planKnockoutCorrection(
  structure: KnockoutStructure,
  seededPlayerIds: readonly string[],
  states: ReadonlyMap<string, KnockoutNodeState>,
  nodeKey: string,
  newOutcome: KnockoutOutcome,
): KnockoutCorrectionPlan {
  const before = resolveKnockout(structure, seededPlayerIds, states);
  const corrected = before.find((node) => node.key === nodeKey);
  if (corrected?.outcome == null) {
    throw new InvalidKnockoutCorrectionError(nodeKey);
  }
  if (corrected.outcome.winnerId === newOutcome.winnerId) {
    return EMPTY_PLAN;
  }
  const correctedStates = new Map(states).set(nodeKey, { status: 'TERMINE', outcome: newOutcome });
  const after = resolveKnockout(structure, seededPlayerIds, correctedStates);
  const impacted = before.filter(
    (node, index) => node.key !== nodeKey && haveDifferentPlayers(node, after[index]),
  );
  const invalidatedNodeKeys = keysWithStatus(impacted, ['TERMINE']);
  return {
    blockingNodeKeys: keysWithStatus(impacted, ['EN_COURS', 'A_VALIDER']),
    invalidatedNodeKeys,
    isConfirmationRequired: invalidatedNodeKeys.length > 0,
  };
}

function haveDifferentPlayers(
  before: ResolvedKnockoutNode,
  after: ResolvedKnockoutNode | undefined,
): boolean {
  return before.player1Id !== after?.player1Id || before.player2Id !== after.player2Id;
}

function keysWithStatus(
  nodes: readonly ResolvedKnockoutNode[],
  statuses: readonly string[],
): string[] {
  return nodes.filter((node) => statuses.includes(node.status)).map((node) => node.key);
}
