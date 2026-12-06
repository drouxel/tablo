import { findMatchScoreViolations, formatMatchScoreViolation } from '@tablo/domain';
import {
  type FakeFinalPhaseState,
  findFakeCorrectionRefusal,
} from './fake-final-phase-api.test-support';
import type { FakeApiRequest, FakeApiResponse } from './fake-fetch.test-support';
import {
  type FakeBracket,
  type FakeMatch,
  type FakePlayer,
  type FakePool,
  type FakeRosterState,
  addFakeBracket,
  addFakePlayer,
  allocateFakeEntityId,
} from './fake-roster-api.test-support';

export interface FakeRoomSource {
  readonly roster: FakeRosterState;
  readonly tableCount: number;
  readonly nowIso: string;
  readonly finalPhase: FakeFinalPhaseState;
}

interface FakeMatchContext {
  readonly bracket: FakeBracket;
  readonly pool: FakePool | null;
  readonly match: FakeMatch;
}

interface FakeSet {
  player1Points: number;
  player2Points: number;
}

type FakeAction =
  'assign' | 'unassign' | 'move' | 'reject-score' | 'validate' | 'correct' | 'forfeit';

const RECENT_RESULT_COUNT = 10;
const LIVE_STATUSES: readonly FakeMatch['status'][] = ['EN_COURS', 'A_VALIDER'];

function apiError(status: number, error: string, violations?: string[]): FakeApiResponse {
  return { status, body: { error, ...(violations ? { violations } : {}) } };
}

function listContexts(roster: FakeRosterState): FakeMatchContext[] {
  return roster.brackets.flatMap((bracket) => {
    const pools = roster.poolsByBracketId.get(bracket.id) ?? [];
    return (roster.matchesByBracketId.get(bracket.id) ?? []).map((match) => ({
      bracket,
      pool: pools.find((pool) => pool.id === match.poolId) ?? null,
      match,
    }));
  });
}

function findPlayer(roster: FakeRosterState, playerId: string | null): FakePlayer {
  const player = roster.players.find((candidate) => candidate.id === playerId);
  if (player === undefined) {
    throw new Error(`Unknown fake player ${String(playerId)}`);
  }
  return player;
}

function toMatchPlayer(roster: FakeRosterState, playerId: string | null) {
  const player = findPlayer(roster, playerId);
  return { id: player.id, displayName: `${player.firstName} ${player.lastName}` };
}

function toRoomMatch(roster: FakeRosterState, context: FakeMatchContext) {
  const { bracket, pool, match } = context;
  return {
    matchId: match.id,
    bracketId: bracket.id,
    bracketName: bracket.name,
    poolName: pool?.name ?? null,
    position: match.position,
    status: match.status,
    tableNumber: match.tableNumber,
    setsToWin: bracket.setsToWin,
    pointsPerSet: bracket.pointsPerSet,
    player1: toMatchPlayer(roster, match.player1Id),
    player2: toMatchPlayer(roster, match.player2Id),
    sets: match.sets,
    startedAt: match.startedAt,
    submittedAt: match.submittedAt,
    finishedAt: match.finishedAt,
    winnerId: match.winnerId,
    forfeitedPlayerId: match.forfeitedPlayerId,
  };
}

function findLastFinishedAt(contexts: readonly FakeMatchContext[], playerId: string | null) {
  const finishes = contexts
    .filter(
      ({ match }) =>
        match.status === 'TERMINE' &&
        match.forfeitedPlayerId === null &&
        match.finishedAt !== null &&
        (match.player1Id === playerId || match.player2Id === playerId),
    )
    .map(({ match }) => match.finishedAt ?? '')
    .toSorted();
  return finishes.at(-1) ?? null;
}

function findBusyPlayers(contexts: readonly FakeMatchContext[], match: FakeMatch) {
  return [match.player1Id, match.player2Id].flatMap((playerId) => {
    const busyMatch = contexts.find(
      (candidate) =>
        LIVE_STATUSES.includes(candidate.match.status) &&
        (candidate.match.player1Id === playerId || candidate.match.player2Id === playerId),
    );
    return busyMatch === undefined || playerId === null
      ? []
      : [{ playerId, tableNumber: busyMatch.match.tableNumber ?? 0 }];
  });
}

function toQueueEntry(
  roster: FakeRosterState,
  contexts: readonly FakeMatchContext[],
  c: FakeMatchContext,
) {
  return {
    matchId: c.match.id,
    bracketId: c.bracket.id,
    bracketName: c.bracket.name,
    poolName: c.pool?.name ?? null,
    position: c.match.position,
    player1: toMatchPlayer(roster, c.match.player1Id),
    player2: toMatchPlayer(roster, c.match.player2Id),
    busyPlayers: findBusyPlayers(contexts, c.match),
    player1LastFinishedAt: findLastFinishedAt(contexts, c.match.player1Id),
    player2LastFinishedAt: findLastFinishedAt(contexts, c.match.player2Id),
  };
}

function buildRoomView(source: FakeRoomSource): FakeApiResponse {
  const { roster } = source;
  const contexts = listContexts(roster).filter(({ bracket }) => bracket.status === 'ACTIF');
  const tables = Array.from({ length: source.tableCount }, (_unused, index) => {
    const context = contexts.find(
      (candidate) =>
        LIVE_STATUSES.includes(candidate.match.status) && candidate.match.tableNumber === index + 1,
    );
    return {
      number: index + 1,
      status: context === undefined ? 'LIBRE' : 'OCCUPEE',
      match: context === undefined ? null : toRoomMatch(roster, context),
    };
  });
  const byDate =
    (key: 'submittedAt' | 'finishedAt') => (first: FakeMatchContext, second: FakeMatchContext) =>
      (first.match[key] ?? '').localeCompare(second.match[key] ?? '');
  return {
    status: 200,
    body: {
      tables,
      queue: contexts
        .filter(({ match }) => match.status === 'PRET')
        .map((context) => toQueueEntry(roster, contexts, context)),
      pendingValidation: contexts
        .filter(({ match }) => match.status === 'A_VALIDER')
        .toSorted(byDate('submittedAt'))
        .map((context) => toRoomMatch(roster, context)),
      recentResults: contexts
        .filter(({ match }) => match.status === 'TERMINE')
        .toSorted((first, second) => byDate('finishedAt')(second, first))
        .slice(0, RECENT_RESULT_COUNT)
        .map((context) => toRoomMatch(roster, context)),
      playedMatchCount: contexts.filter(({ match }) => match.status === 'TERMINE').length,
      totalMatchCount: contexts.length,
    },
  };
}

function invalidState(action: string, match: FakeMatch): FakeApiResponse {
  return apiError(409, 'INVALID_MATCH_STATE', [action, match.status]);
}

function isTableFree(contexts: readonly FakeMatchContext[], tableNumber: number): boolean {
  return !contexts.some(
    ({ match }) => LIVE_STATUSES.includes(match.status) && match.tableNumber === tableNumber,
  );
}

function takeTable(
  source: FakeRoomSource,
  contexts: readonly FakeMatchContext[],
  context: FakeMatchContext,
  tableNumber: number,
): FakeApiResponse | null {
  if (tableNumber < 1 || tableNumber > source.tableCount) {
    return apiError(404, 'TABLE_NOT_FOUND');
  }
  if (!isTableFree(contexts, tableNumber)) {
    return apiError(409, 'TABLE_NOT_FREE');
  }
  const busyPlayers = findBusyPlayers(contexts, context.match);
  if (context.match.status === 'PRET' && busyPlayers.length > 0) {
    return { status: 409, body: { error: 'PLAYER_BUSY', busyPlayers } };
  }
  return null;
}

function handleAssign(source: FakeRoomSource, context: FakeMatchContext, body: unknown) {
  if (context.match.status !== 'PRET') {
    return invalidState('assign', context.match);
  }
  const { tableNumber } = body as { tableNumber: number };
  const refusal = takeTable(source, listContexts(source.roster), context, tableNumber);
  if (refusal !== null) {
    return refusal;
  }
  Object.assign(context.match, { status: 'EN_COURS', tableNumber, startedAt: source.nowIso });
  return { status: 200, body: toRoomMatch(source.roster, context) };
}

function handleMove(source: FakeRoomSource, context: FakeMatchContext, body: unknown) {
  if (context.match.status !== 'EN_COURS') {
    return invalidState('move', context.match);
  }
  const { tableNumber } = body as { tableNumber: number };
  const refusal = takeTable(source, listContexts(source.roster), context, tableNumber);
  if (refusal !== null) {
    return refusal;
  }
  context.match.tableNumber = tableNumber;
  return { status: 200, body: toRoomMatch(source.roster, context) };
}

function handleUnassign(source: FakeRoomSource, context: FakeMatchContext) {
  if (context.match.status !== 'EN_COURS') {
    return invalidState('unassign', context.match);
  }
  Object.assign(context.match, { status: 'PRET', tableNumber: null, startedAt: null });
  return { status: 200, body: toRoomMatch(source.roster, context) };
}

function handleRejectScore(source: FakeRoomSource, context: FakeMatchContext) {
  if (context.match.status !== 'A_VALIDER') {
    return invalidState('reject-score', context.match);
  }
  Object.assign(context.match, { status: 'EN_COURS', sets: null, submittedAt: null });
  return { status: 200, body: toRoomMatch(source.roster, context) };
}

function findScoreRefusal(context: FakeMatchContext, sets: FakeSet[]): FakeApiResponse | null {
  const violations = findMatchScoreViolations(sets, {
    setsToWin: context.bracket.setsToWin,
    pointsPerSet: context.bracket.pointsPerSet,
  }).map(formatMatchScoreViolation);
  return violations.length === 0 ? null : apiError(400, 'INVALID_MATCH_SCORE', violations);
}

function finishMatch(source: FakeRoomSource, context: FakeMatchContext, sets: FakeSet[]) {
  const player1SetCount = sets.filter((set) => set.player1Points > set.player2Points).length;
  const winnerId =
    player1SetCount >= context.bracket.setsToWin
      ? context.match.player1Id
      : context.match.player2Id;
  Object.assign(context.match, {
    status: 'TERMINE',
    sets,
    winnerId,
    tableNumber: null,
    finishedAt: source.nowIso,
  });
  return { status: 200, body: toRoomMatch(source.roster, context) };
}

function handleValidate(source: FakeRoomSource, context: FakeMatchContext, body: unknown) {
  const { match } = context;
  const { sets } = body as { sets?: FakeSet[] };
  if (match.status !== 'A_VALIDER' && match.status !== 'EN_COURS') {
    return invalidState('validate', match);
  }
  const scoreToApply = sets ?? (match.status === 'A_VALIDER' ? match.sets : null);
  if (scoreToApply === null) {
    return apiError(400, 'INVALID_MATCH_SCORE', ['NO_SETS']);
  }
  return findScoreRefusal(context, scoreToApply) ?? finishMatch(source, context, scoreToApply);
}

function handleCorrect(source: FakeRoomSource, context: FakeMatchContext, body: unknown) {
  const { match } = context;
  if (match.status !== 'TERMINE' || match.forfeitedPlayerId !== null) {
    return invalidState('correct', match);
  }
  const { sets } = body as { sets: FakeSet[] };
  const hasConfirmedInvalidation =
    (body as Record<string, unknown>)['confirmInvalidation'] === true;
  const cascadeRefusal = findFakeCorrectionRefusal(
    source.finalPhase,
    context.pool !== null,
    hasConfirmedInvalidation,
  );
  return cascadeRefusal ?? findScoreRefusal(context, sets) ?? finishMatch(source, context, sets);
}

function handleForfeit(source: FakeRoomSource, context: FakeMatchContext, body: unknown) {
  const { match } = context;
  if (match.status === 'TERMINE' || match.status === 'EN_ATTENTE') {
    return invalidState('forfeit', match);
  }
  const { forfeitedPlayerId } = body as { forfeitedPlayerId: string };
  Object.assign(match, {
    status: 'TERMINE',
    forfeitedPlayerId,
    winnerId: forfeitedPlayerId === match.player1Id ? match.player2Id : match.player1Id,
    sets: null,
    tableNumber: null,
    finishedAt: source.nowIso,
  });
  return { status: 200, body: toRoomMatch(source.roster, context) };
}

function handleAction(
  source: FakeRoomSource,
  context: FakeMatchContext,
  action: FakeAction,
  body: unknown,
): FakeApiResponse {
  switch (action) {
    case 'assign':
      return handleAssign(source, context, body);
    case 'unassign':
      return handleUnassign(source, context);
    case 'move':
      return handleMove(source, context, body);
    case 'reject-score':
      return handleRejectScore(source, context);
    case 'validate':
      return handleValidate(source, context, body);
    case 'correct':
      return handleCorrect(source, context, body);
    case 'forfeit':
      return handleForfeit(source, context, body);
  }
}

/**
 * Simule `GET /room` et les actions `POST /matches/:id/:action` sur les matchs de l'état simulé ;
 * retourne `null` pour une adresse qui ne concerne pas la salle.
 */
export function handleFakeRoomRequest(
  source: FakeRoomSource,
  request: FakeApiRequest,
): FakeApiResponse | null {
  if (/\/admin\/room$/.test(request.path)) {
    return buildRoomView(source);
  }
  const matched = /\/admin\/matches\/([^/]+)\/([^/]+)$/.exec(request.path);
  if (matched === null) {
    return null;
  }
  const context = listContexts(source.roster).find(({ match }) => match.id === matched[1]);
  return context === undefined
    ? apiError(404, 'MATCH_NOT_FOUND')
    : handleAction(source, context, matched[2] as FakeAction, request.body);
}

export interface FakeStartedBracket {
  readonly bracket: FakeBracket;
  readonly pool: FakePool;
  readonly players: readonly FakePlayer[];
  readonly matches: readonly FakeMatch[];
}

export interface FakeStartedBracketOptions {
  readonly name?: string;
  readonly setsToWin?: number;
  readonly pointsPerSet?: number;
  readonly playerNames: readonly (readonly [string, string])[];
}

/** Ajoute un tableau actif d'une poule « A » dont tous les matchs sont prêts, dans l'ordre du calendrier. */
export function addFakeStartedBracket(
  roster: FakeRosterState,
  options: FakeStartedBracketOptions,
): FakeStartedBracket {
  const bracket = addFakeBracket(roster, {
    name: options.name ?? 'Seniors M',
    setsToWin: options.setsToWin ?? 3,
    pointsPerSet: options.pointsPerSet ?? 11,
    status: 'ACTIF',
  });
  const players = options.playerNames.map(([firstName, lastName]) =>
    addFakePlayer(roster, { firstName, lastName, bracketIds: [bracket.id] }),
  );
  const pool: FakePool = {
    id: allocateFakeEntityId(roster),
    name: 'A',
    playerIds: players.map((player) => player.id),
  };
  const matches = players.flatMap((first, index) =>
    players.slice(index + 1).map((second): FakeMatch => ({
      id: allocateFakeEntityId(roster),
      poolId: pool.id,
      position: 0,
      player1Id: first.id,
      player2Id: second.id,
      status: 'PRET',
      winnerId: null,
      forfeitedPlayerId: null,
      tableNumber: null,
      sets: null,
      startedAt: null,
      submittedAt: null,
      finishedAt: null,
    })),
  );
  matches.forEach((match, index) => (match.position = index + 1));
  roster.poolsByBracketId.set(bracket.id, [pool]);
  roster.matchesByBracketId.set(bracket.id, [
    ...(roster.matchesByBracketId.get(bracket.id) ?? []),
    ...matches,
  ]);
  return { bracket, pool, players, matches };
}
