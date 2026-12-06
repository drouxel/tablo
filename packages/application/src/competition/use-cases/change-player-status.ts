import { declareForfeit, planForfeitCascade, type PlayerGlobalStatus } from '@tablo/domain';
import type { ClockPort } from '../../ports/clock.port';
import type { RealtimeEvent, RealtimeEventBusPort } from '../../ports/realtime-event-bus.port';
import type {
  CompetitionRepositories,
  MatchRecord,
  PlayerRecord,
  TournamentUnitOfWorkPort,
} from '../ports/competition-ports';
import { synchronizeKnockoutTrees, type PropagationResult } from './knockout-propagation';
import { toLifecycleState } from './match-commands';
import { changeNotifications, publishAll, roomChangedNotification } from './match-notifications';
import { requirePlayer } from './player-use-cases';

export interface ForfeitCascadeSummary {
  readonly awardedMatchCount: number;
}

export interface PlayerStatusChange {
  readonly player: PlayerRecord;
  readonly forfeitCascade: ForfeitCascadeSummary;
}

export interface ChangePlayerStatusDependencies {
  readonly unitOfWork: TournamentUnitOfWorkPort;
  readonly eventBus: RealtimeEventBusPort;
  readonly clock: ClockPort;
}

interface CascadeOutcome {
  readonly awardedMatchCount: number;
  readonly notifications: readonly RealtimeEvent[];
}

/**
 * Change le statut global d'un joueur. Passer à `FORFAIT` attribue la victoire par forfait à ses adversaires
 * sur tous ses matchs non terminés des tableaux lancés (prêts, en cours, à valider) et libère les tables.
 */
export async function changePlayerStatus(
  dependencies: ChangePlayerStatusDependencies,
  tournamentId: string,
  playerId: string,
  globalStatus: PlayerGlobalStatus,
): Promise<PlayerStatusChange> {
  const outcome = await dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    await requirePlayer(repositories, tournamentId, playerId);
    await repositories.players.updateGlobalStatus(tournamentId, playerId, globalStatus);
    const cascade =
      globalStatus === 'FORFAIT'
        ? await applyForfeitCascade(repositories, tournamentId, playerId, dependencies.clock.now())
        : { awardedMatchCount: 0, notifications: [] };
    return { cascade, player: await requirePlayer(repositories, tournamentId, playerId) };
  });
  publishAll(dependencies.eventBus, tournamentId, outcome.cascade.notifications);
  return {
    player: outcome.player,
    forfeitCascade: { awardedMatchCount: outcome.cascade.awardedMatchCount },
  };
}

async function applyForfeitCascade(
  repositories: CompetitionRepositories,
  tournamentId: string,
  playerId: string,
  now: Date,
): Promise<CascadeOutcome> {
  const matches = await repositories.matches.listInActiveBrackets(tournamentId);
  const awards = planForfeitCascade(matches, playerId);
  const notifications: RealtimeEvent[] = [];
  for (const award of awards) {
    const match = matches.find((candidate) => candidate.id === award.matchId) as MatchRecord;
    notifications.push(...(await forfeitMatch(repositories, tournamentId, match, playerId, now)));
  }
  const propagated = await propagateToKnockoutTrees(repositories, tournamentId, now);
  const awardedMatchCount = awards.length + propagated.automaticForfeitCount;
  return {
    awardedMatchCount,
    notifications:
      awardedMatchCount > 0 || propagated.notifications.length > 0
        ? [...notifications, ...propagated.notifications, roomChangedNotification()]
        : [],
  };
}

async function propagateToKnockoutTrees(
  repositories: CompetitionRepositories,
  tournamentId: string,
  now: Date,
): Promise<PropagationResult> {
  const brackets = await repositories.brackets.listByTournament(tournamentId);
  const notifications: RealtimeEvent[] = [];
  let automaticForfeitCount = 0;
  for (const bracket of brackets.filter((candidate) => candidate.status === 'ACTIF')) {
    const result = await synchronizeKnockoutTrees({ repositories, tournamentId, now }, bracket);
    notifications.push(...result.notifications);
    automaticForfeitCount += result.automaticForfeitCount;
  }
  return { notifications, automaticForfeitCount };
}

async function forfeitMatch(
  repositories: CompetitionRepositories,
  tournamentId: string,
  match: MatchRecord,
  playerId: string,
  now: Date,
): Promise<RealtimeEvent[]> {
  const forfeited = declareForfeit(toLifecycleState(match), playerId);
  await repositories.matches.save(tournamentId, match.id, {
    status: forfeited.status,
    tableNumber: forfeited.tableNumber,
    sets: forfeited.sets,
    winnerId: forfeited.winnerId,
    forfeitedPlayerId: forfeited.forfeitedPlayerId,
    startedAt: match.startedAt,
    submittedAt: null,
    finishedAt: now,
  });
  if (match.tableNumber !== null) {
    await repositories.tables.release(tournamentId, match.tableNumber);
  }
  return changeNotifications(match, { ...match, tableNumber: null, status: 'TERMINE' });
}
