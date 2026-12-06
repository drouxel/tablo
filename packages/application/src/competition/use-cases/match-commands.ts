import {
  assignToTable,
  cancelCall,
  completeMatch,
  correctResult,
  declareForfeit,
  findBusyPlayers,
  moveToTable,
  rejectScore,
  submitScore,
  type MatchLifecycleState,
  type SetScore,
} from '@tablo/domain';
import {
  MatchNotFoundError,
  PlayerBusyError,
  ScoreEntryDisabledError,
  TableNotFoundError,
  TableNotFreeError,
} from '../errors';
import {
  loadMatchViewContext,
  requireBracket,
  toPublicMatchView,
  toRoomMatchView,
  type PublicMatchView,
  type RoomMatchView,
} from '../match-views';
import type { ClockPort } from '../../ports/clock.port';
import type { RealtimeEvent, RealtimeEventBusPort } from '../../ports/realtime-event-bus.port';
import type {
  CompetitionRepositories,
  JournalEntry,
  MatchRecord,
  MatchUpdate,
  TournamentUnitOfWorkPort,
} from '../ports/competition-ports';

export interface MatchCommandDependencies {
  readonly unitOfWork: TournamentUnitOfWorkPort;
  readonly eventBus: RealtimeEventBusPort;
  readonly clock: ClockPort;
}

interface SavedMatch {
  readonly view: RoomMatchView;
  readonly record: MatchRecord;
  readonly notifications: readonly RealtimeEvent[];
}

interface CommandScope {
  readonly repositories: CompetitionRepositories;
  readonly tournamentId: string;
  readonly now: Date;
}

/** Affecte un match prêt à une table libre ; refuse un joueur déjà engagé sur une autre table. */
export function assignMatchToTable(
  dependencies: MatchCommandDependencies,
  tournamentId: string,
  matchId: string,
  tableNumber: number,
): Promise<RoomMatchView> {
  return runRoomCommand(dependencies, tournamentId, matchId, async (scope, match) => {
    const assigned = assignToTable(toLifecycleState(match), tableNumber);
    await assertTableIsFree(scope, tableNumber);
    await assertPlayersAreAvailable(scope, match);
    await scope.repositories.tables.occupy(tournamentId, tableNumber, matchId);
    return saveState(scope, match, assigned, { startedAt: scope.now, submittedAt: null });
  });
}

/** Annule l'appel d'un match en cours : il repasse prêt et sa table est libérée. */
export function cancelMatchCall(
  dependencies: MatchCommandDependencies,
  tournamentId: string,
  matchId: string,
): Promise<RoomMatchView> {
  return runRoomCommand(dependencies, tournamentId, matchId, async (scope, match) => {
    const cancelled = cancelCall(toLifecycleState(match));
    await releaseTableOf(scope, match);
    return saveState(scope, match, cancelled, { startedAt: null, submittedAt: null });
  });
}

/** Déplace un match en cours vers une autre table libre (incident matériel). */
export function moveMatchToTable(
  dependencies: MatchCommandDependencies,
  tournamentId: string,
  matchId: string,
  tableNumber: number,
): Promise<RoomMatchView> {
  return runRoomCommand(dependencies, tournamentId, matchId, async (scope, match) => {
    const moved = moveToTable(toLifecycleState(match), tableNumber);
    await assertTableIsFree(scope, tableNumber);
    await releaseTableOf(scope, match);
    await scope.repositories.tables.occupy(tournamentId, tableNumber, matchId);
    return saveState(scope, match, moved, {});
  });
}

/** Rejette le score soumis : le match repasse en cours et la table affiche à nouveau la saisie. */
export function rejectMatchScore(
  dependencies: MatchCommandDependencies,
  tournamentId: string,
  matchId: string,
): Promise<RoomMatchView> {
  return runRoomCommand(dependencies, tournamentId, matchId, (scope, match) =>
    saveState(scope, match, rejectScore(toLifecycleState(match)), { submittedAt: null }),
  );
}

/**
 * Valide un match : le score soumis est validé, ou remplacé par `sets` (correction du juge-arbitre) ;
 * pour un match en cours, `sets` est la saisie directe d'une feuille papier. La table est libérée.
 */
export function validateMatch(
  dependencies: MatchCommandDependencies,
  tournamentId: string,
  matchId: string,
  sets: readonly SetScore[] | undefined,
): Promise<RoomMatchView> {
  return runRoomCommand(dependencies, tournamentId, matchId, async (scope, match) => {
    const rules = await requireBracketOf(scope, match);
    const completed = completeMatch(toLifecycleState(match), sets, rules);
    await releaseTableOf(scope, match);
    return saveState(scope, match, completed, { finishedAt: scope.now });
  });
}

/** Corrige le score d'un match joué et terminé. */
export function correctMatchResult(
  dependencies: MatchCommandDependencies,
  tournamentId: string,
  matchId: string,
  sets: readonly SetScore[],
): Promise<RoomMatchView> {
  return runRoomCommand(dependencies, tournamentId, matchId, async (scope, match) => {
    const rules = await requireBracketOf(scope, match);
    return saveState(scope, match, correctResult(toLifecycleState(match), sets, rules), {});
  });
}

/** Déclare le forfait d'un joueur : son adversaire gagne et la table est libérée. */
export function declareMatchForfeit(
  dependencies: MatchCommandDependencies,
  tournamentId: string,
  matchId: string,
  forfeitedPlayerId: string,
): Promise<RoomMatchView> {
  return runRoomCommand(dependencies, tournamentId, matchId, async (scope, match) => {
    const forfeited = declareForfeit(toLifecycleState(match), forfeitedPlayerId);
    await releaseTableOf(scope, match);
    return saveState(scope, match, forfeited, { finishedAt: scope.now, submittedAt: null });
  });
}

/**
 * Enregistre le score soumis depuis la table. Refusé si le tournoi n'utilise que les feuilles papier ;
 * le juge-arbitre est alerté du score à valider.
 */
export async function submitMatchScore(
  dependencies: MatchCommandDependencies,
  tournamentId: string,
  matchId: string,
  sets: readonly SetScore[],
): Promise<PublicMatchView> {
  const outcome = await dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    const scope = { repositories, tournamentId, now: dependencies.clock.now() };
    const match = await requireMatch(scope, matchId);
    const context = await loadMatchViewContext(repositories, tournamentId);
    if (context.scoreEntryMode === 'PAPER_SHEET') {
      throw new ScoreEntryDisabledError();
    }
    const rules = requireBracket(match, context);
    const submitted = submitScore(toLifecycleState(match), sets, rules);
    const saved = await saveState(scope, match, submitted, { submittedAt: scope.now });
    return { saved, context };
  });
  publishAll(dependencies.eventBus, tournamentId, [
    scoreSubmittedNotification(matchId, outcome.saved.record.tableNumber as number),
    ...outcome.saved.notifications,
  ]);
  return toPublicMatchView(outcome.saved.record, outcome.context);
}

async function runRoomCommand(
  dependencies: MatchCommandDependencies,
  tournamentId: string,
  matchId: string,
  work: (scope: CommandScope, match: MatchRecord) => Promise<SavedMatch>,
): Promise<RoomMatchView> {
  const outcome = await dependencies.unitOfWork.execute(tournamentId, async (repositories) => {
    const scope = { repositories, tournamentId, now: dependencies.clock.now() };
    return work(scope, await requireMatch(scope, matchId));
  });
  publishAll(dependencies.eventBus, tournamentId, outcome.notifications);
  return outcome.view;
}

export async function requireMatch(scope: CommandScope, matchId: string): Promise<MatchRecord> {
  const match = await scope.repositories.matches.findById(scope.tournamentId, matchId);
  if (match === undefined) {
    throw new MatchNotFoundError(matchId);
  }
  return match;
}

async function requireBracketOf(scope: CommandScope, match: MatchRecord) {
  const context = await loadMatchViewContext(scope.repositories, scope.tournamentId);
  return requireBracket(match, context);
}

async function assertTableIsFree(scope: CommandScope, tableNumber: number): Promise<void> {
  const table = await scope.repositories.tables.find(scope.tournamentId, tableNumber);
  if (table === undefined) {
    throw new TableNotFoundError(tableNumber);
  }
  if (table.status !== 'LIBRE') {
    throw new TableNotFreeError(tableNumber);
  }
}

async function assertPlayersAreAvailable(scope: CommandScope, match: MatchRecord): Promise<void> {
  const activeMatches = await scope.repositories.matches.listInActiveBrackets(scope.tournamentId);
  const busyPlayers = findBusyPlayers(activeMatches, [
    match.player1Id as string,
    match.player2Id as string,
  ]);
  if (busyPlayers.length > 0) {
    throw new PlayerBusyError(busyPlayers);
  }
}

async function releaseTableOf(scope: CommandScope, match: MatchRecord): Promise<void> {
  if (match.tableNumber !== null) {
    await scope.repositories.tables.release(scope.tournamentId, match.tableNumber);
  }
}

type TimestampChanges = Partial<Pick<MatchUpdate, 'startedAt' | 'submittedAt' | 'finishedAt'>>;

async function saveState(
  scope: CommandScope,
  previous: MatchRecord,
  next: MatchLifecycleState,
  timestamps: TimestampChanges,
): Promise<SavedMatch> {
  const update: MatchUpdate = {
    status: next.status,
    tableNumber: next.tableNumber,
    sets: next.sets,
    winnerId: next.winnerId,
    forfeitedPlayerId: next.forfeitedPlayerId,
    startedAt: timestamps.startedAt === undefined ? previous.startedAt : timestamps.startedAt,
    submittedAt:
      timestamps.submittedAt === undefined ? previous.submittedAt : timestamps.submittedAt,
    finishedAt: timestamps.finishedAt === undefined ? previous.finishedAt : timestamps.finishedAt,
  };
  await scope.repositories.matches.save(scope.tournamentId, previous.id, update);
  await scope.repositories.journal.append(scope.tournamentId, [
    journalEntryOf(previous, update, scope.now),
  ]);
  const context = await loadMatchViewContext(scope.repositories, scope.tournamentId);
  const saved: MatchRecord = { ...previous, ...update };
  return {
    view: toRoomMatchView(saved, context),
    record: saved,
    notifications: changeNotifications(previous, saved),
  };
}

export function toLifecycleState(match: MatchRecord): MatchLifecycleState {
  return {
    status: match.status,
    player1Id: match.player1Id,
    player2Id: match.player2Id,
    tableNumber: match.tableNumber,
    sets: match.sets,
    winnerId: match.winnerId,
    forfeitedPlayerId: match.forfeitedPlayerId,
  };
}

function journalEntryOf(
  previous: MatchRecord,
  update: MatchUpdate,
  occurredAt: Date,
): JournalEntry {
  return {
    type: 'MatchStatusChanged',
    payload: {
      matchId: previous.id,
      from: previous.status,
      to: update.status,
      tableNumber: update.tableNumber,
    },
    occurredAt,
  };
}

/** Notifications temps réel d'un changement de match : tables touchées, match, salle du juge-arbitre. */
export function changeNotifications(previous: MatchRecord, next: MatchRecord): RealtimeEvent[] {
  const tableNumbers = [previous.tableNumber, next.tableNumber].filter(
    (tableNumber, index, all): tableNumber is number =>
      tableNumber !== null && all.indexOf(tableNumber) === index,
  );
  return [
    ...tableNumbers.map((tableNumber) => tableChangedNotification(tableNumber)),
    { type: 'match-changed', data: { matchId: next.id }, audience: 'PUBLIC' },
    roomChangedNotification(),
  ];
}

export function tableChangedNotification(tableNumber: number): RealtimeEvent {
  return { type: 'table-changed', data: { tableNumber }, audience: 'PUBLIC' };
}

export function roomChangedNotification(): RealtimeEvent {
  return { type: 'room-changed', data: {}, audience: 'ADMIN' };
}

function scoreSubmittedNotification(matchId: string, tableNumber: number): RealtimeEvent {
  return { type: 'score-submitted', data: { matchId, tableNumber }, audience: 'ADMIN' };
}

export function publishAll(
  eventBus: RealtimeEventBusPort,
  tournamentId: string,
  notifications: readonly RealtimeEvent[],
): void {
  notifications.forEach((notification) => eventBus.publish(tournamentId, notification));
}
