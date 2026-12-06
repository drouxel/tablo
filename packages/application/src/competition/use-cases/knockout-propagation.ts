import {
  findNextAutomaticForfeit,
  resolveKnockout,
  type AutomaticForfeit,
  type KnockoutNodeState,
  type ResolvedKnockoutNode,
} from '@tablo/domain';
import type { RealtimeEvent } from '../../ports/realtime-event-bus.port';
import type {
  BracketRecord,
  CompetitionRepositories,
  MatchRecord,
  MatchUpdate,
} from '../ports/competition-ports';
import { changeNotifications } from './match-notifications';
import { loadTreeStates, toNodeStates, type TreeState } from './knockout-trees';

export interface PropagationScope {
  readonly repositories: CompetitionRepositories;
  readonly tournamentId: string;
  readonly now: Date;
}

/**
 * Recalcule les joueurs et les statuts de tous les matchs des arbres d'un tableau à partir des
 * résultats enregistrés : les vainqueurs et perdants avancent, les résultats devenus incohérents
 * sont effacés et les forfaits en chaîne sont attribués. Retourne les notifications à publier.
 */
export async function synchronizeKnockoutTrees(
  scope: PropagationScope,
  bracket: BracketRecord,
): Promise<PropagationResult> {
  const trees = await loadTreeStates(scope.repositories, scope.tournamentId, bracket);
  const players = await scope.repositories.players.listByTournament(scope.tournamentId);
  const forfeitedPlayerIds = new Set(
    players.filter((player) => player.globalStatus === 'FORFAIT').map((player) => player.id),
  );
  const notifications: RealtimeEvent[] = [];
  let automaticForfeitCount = 0;
  for (const tree of trees) {
    const result = await synchronizeTree(scope, tree, forfeitedPlayerIds);
    notifications.push(...result.notifications);
    automaticForfeitCount += result.automaticForfeitCount;
  }
  return { notifications, automaticForfeitCount };
}

export interface PropagationResult {
  readonly notifications: readonly RealtimeEvent[];
  readonly automaticForfeitCount: number;
}

interface TreeResolution {
  readonly resolved: readonly ResolvedKnockoutNode[];
  readonly automaticForfeits: ReadonlyMap<string, AutomaticForfeit>;
}

async function synchronizeTree(
  scope: PropagationScope,
  tree: TreeState,
  forfeitedPlayerIds: ReadonlySet<string>,
): Promise<PropagationResult> {
  const { resolved, automaticForfeits } = resolveWithForfeits(tree, forfeitedPlayerIds);
  const notifications: RealtimeEvent[] = [];
  for (const node of resolved) {
    const previous = tree.matchesByKey.get(node.key) as MatchRecord;
    const update = buildUpdate(previous, node, automaticForfeits.get(node.key), scope.now);
    if (update !== undefined) {
      await saveTreeMatch(scope, previous, update);
      notifications.push(...changeNotifications(previous, { ...previous, ...update }));
    }
  }
  return { notifications, automaticForfeitCount: automaticForfeits.size };
}

function resolveWithForfeits(
  tree: TreeState,
  forfeitedPlayerIds: ReadonlySet<string>,
): TreeResolution {
  let states: Map<string, KnockoutNodeState> = toNodeStates(tree.matchesByKey);
  let resolved = resolveKnockout(tree.structure, tree.seededPlayerIds, states);
  const automaticForfeits = new Map<string, AutomaticForfeit>();
  for (let attempt = 0; attempt <= tree.structure.nodes.length; attempt += 1) {
    const forfeit = findNextAutomaticForfeit(resolved, forfeitedPlayerIds);
    if (forfeit === undefined) {
      break;
    }
    automaticForfeits.set(forfeit.nodeKey, forfeit);
    states = new Map(states).set(forfeit.nodeKey, {
      status: 'TERMINE',
      outcome: { winnerId: forfeit.winnerId, loserId: forfeit.forfeitedPlayerId },
    });
    resolved = resolveKnockout(tree.structure, tree.seededPlayerIds, states);
  }
  return { resolved, automaticForfeits };
}

function buildUpdate(
  previous: MatchRecord,
  node: ResolvedKnockoutNode,
  forfeit: AutomaticForfeit | undefined,
  now: Date,
): MatchUpdate | undefined {
  if (forfeit !== undefined) {
    return forfeitUpdate(previous, node, forfeit, now);
  }
  const hasChangedPlayers =
    previous.player1Id !== node.player1Id || previous.player2Id !== node.player2Id;
  if (node.isOutcomeStale || hasChangedPlayers || previous.status !== node.status) {
    return node.isOutcomeStale || previous.status === 'TERMINE'
      ? clearedResultUpdate(previous, node)
      : {
          ...currentFields(previous),
          player1Id: node.player1Id,
          player2Id: node.player2Id,
          status: node.status,
        };
  }
  return undefined;
}

function currentFields(match: MatchRecord): MatchUpdate {
  return {
    status: match.status,
    tableNumber: match.tableNumber,
    sets: match.sets,
    winnerId: match.winnerId,
    forfeitedPlayerId: match.forfeitedPlayerId,
    startedAt: match.startedAt,
    submittedAt: match.submittedAt,
    finishedAt: match.finishedAt,
  };
}

function forfeitUpdate(
  previous: MatchRecord,
  node: ResolvedKnockoutNode,
  forfeit: AutomaticForfeit,
  now: Date,
): MatchUpdate {
  return {
    ...currentFields(previous),
    player1Id: node.player1Id,
    player2Id: node.player2Id,
    status: 'TERMINE',
    sets: null,
    winnerId: forfeit.winnerId,
    forfeitedPlayerId: forfeit.forfeitedPlayerId,
    finishedAt: now,
  };
}

function clearedResultUpdate(previous: MatchRecord, node: ResolvedKnockoutNode): MatchUpdate {
  return {
    ...currentFields(previous),
    player1Id: node.player1Id,
    player2Id: node.player2Id,
    status: node.status,
    sets: null,
    winnerId: null,
    forfeitedPlayerId: null,
    startedAt: null,
    submittedAt: null,
    finishedAt: null,
  };
}

async function saveTreeMatch(
  scope: PropagationScope,
  previous: MatchRecord,
  update: MatchUpdate,
): Promise<void> {
  await scope.repositories.matches.save(scope.tournamentId, previous.id, update);
  await scope.repositories.journal.append(scope.tournamentId, [
    {
      type: 'KnockoutMatchUpdated',
      payload: { matchId: previous.id, from: previous.status, to: update.status },
      occurredAt: scope.now,
    },
  ]);
}
