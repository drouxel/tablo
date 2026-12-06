import type {
  AutomaticForfeit,
  KnockoutNode,
  KnockoutNodeState,
  KnockoutOutcome,
  KnockoutStructure,
  ResolvedKnockoutNode,
  SlotSource,
} from './knockout-types';

export function resolveSourcePlayerId(
  source: SlotSource,
  seededPlayerIds: readonly string[],
  resolvedByKey: ReadonlyMap<string, ResolvedKnockoutNode>,
): string | null {
  if (source.kind === 'SEED') {
    return seededPlayerIds[source.seedIndex] ?? null;
  }
  const outcome = resolvedByKey.get(source.nodeKey)?.outcome ?? null;
  if (outcome === null) {
    return null;
  }
  return source.kind === 'WINNER_OF' ? outcome.winnerId : outcome.loserId;
}

/**
 * Résout les joueurs et le statut de chaque match, dans l'ordre topologique de la structure.
 * Un résultat enregistré ne vaut que si ses joueurs sont exactement ceux du match.
 */
export function resolveKnockout(
  structure: KnockoutStructure,
  seededPlayerIds: readonly string[],
  states: ReadonlyMap<string, KnockoutNodeState>,
): ResolvedKnockoutNode[] {
  const resolvedByKey = new Map<string, ResolvedKnockoutNode>();
  return structure.nodes.map((node) => {
    const resolved = resolveNode(node, seededPlayerIds, states.get(node.key), resolvedByKey);
    resolvedByKey.set(node.key, resolved);
    return resolved;
  });
}

function resolveNode(
  node: KnockoutNode,
  seededPlayerIds: readonly string[],
  state: KnockoutNodeState | undefined,
  resolvedByKey: ReadonlyMap<string, ResolvedKnockoutNode>,
): ResolvedKnockoutNode {
  const player1Id = resolveSourcePlayerId(node.slot1, seededPlayerIds, resolvedByKey);
  const player2Id = resolveSourcePlayerId(node.slot2, seededPlayerIds, resolvedByKey);
  const base = { key: node.key, player1Id, player2Id, outcome: null, isOutcomeStale: false };
  if (player1Id === null || player2Id === null) {
    return {
      ...base,
      status: 'EN_ATTENTE',
      isOutcomeStale: state?.status === 'TERMINE',
    };
  }
  return resolveReadyNode(base, player1Id, player2Id, state);
}

function resolveReadyNode(
  base: Omit<ResolvedKnockoutNode, 'status'>,
  player1Id: string,
  player2Id: string,
  state: KnockoutNodeState | undefined,
): ResolvedKnockoutNode {
  if (state?.status === 'EN_COURS' || state?.status === 'A_VALIDER') {
    return { ...base, status: state.status };
  }
  if (state?.status === 'TERMINE') {
    return isOutcomeValid(state.outcome, player1Id, player2Id)
      ? { ...base, status: 'TERMINE', outcome: state.outcome }
      : { ...base, status: 'PRET', isOutcomeStale: true };
  }
  return { ...base, status: 'PRET' };
}

function isOutcomeValid(
  outcome: KnockoutOutcome | null,
  player1Id: string,
  player2Id: string,
): outcome is KnockoutOutcome {
  if (outcome === null) {
    return false;
  }
  const isDirect = outcome.winnerId === player1Id && outcome.loserId === player2Id;
  const isReversed = outcome.winnerId === player2Id && outcome.loserId === player1Id;
  return isDirect || isReversed;
}

/** Premier match prêt dont un joueur est déclaré forfait ; le joueur 1 déclare forfait si les deux le sont. */
export function findNextAutomaticForfeit(
  resolved: readonly ResolvedKnockoutNode[],
  forfeitedPlayerIds: ReadonlySet<string>,
): AutomaticForfeit | undefined {
  for (const node of resolved) {
    const player1Id = node.player1Id as string;
    const player2Id = node.player2Id as string;
    if (node.status !== 'PRET') {
      continue;
    }
    if (forfeitedPlayerIds.has(player1Id)) {
      return { nodeKey: node.key, forfeitedPlayerId: player1Id, winnerId: player2Id };
    }
    if (forfeitedPlayerIds.has(player2Id)) {
      return { nodeKey: node.key, forfeitedPlayerId: player2Id, winnerId: player1Id };
    }
  }
  return undefined;
}

export function isKnockoutComplete(
  structure: KnockoutStructure,
  resolved: readonly ResolvedKnockoutNode[],
): boolean {
  return (
    resolved.length === structure.nodes.length &&
    resolved.every((node) => node.status === 'TERMINE')
  );
}
