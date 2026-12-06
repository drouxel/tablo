export interface FakeRosterRequest {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
}

export interface FakeRosterResponse {
  readonly status: number;
  readonly body?: unknown;
}

export interface FakePlayer {
  id: string;
  firstName: string;
  lastName: string;
  rating: number;
  globalStatus: 'PRESENT' | 'ABSENT' | 'FORFAIT';
  bracketIds: string[];
}

export interface FakeBracket {
  id: string;
  name: string;
  format: 'POULES_PUIS_TABLEAU' | 'TABLEAU_DIRECT' | 'POULE_UNIQUE';
  setsToWin: number;
  pointsPerSet: number;
  exclusiveGroup: string | null;
  poolPhase: {
    poolSize: number;
    qualifiersPerPool: number;
    hasConsolation: boolean;
    hasMainFullRanking: boolean;
    hasConsolationFullRanking: boolean;
  } | null;
  status: 'BROUILLON' | 'ACTIF';
}

export interface FakePool {
  id: string;
  name: string;
  playerIds: string[];
}

export interface FakeMatch {
  id: string;
  poolId: string | null;
  position: number;
  player1Id: string | null;
  player2Id: string | null;
  status: 'EN_ATTENTE' | 'PRET' | 'EN_COURS' | 'A_VALIDER' | 'TERMINE';
  winnerId: string | null;
  forfeitedPlayerId: string | null;
  tableNumber: number | null;
  sets: { player1Points: number; player2Points: number }[] | null;
  startedAt: string | null;
  submittedAt: string | null;
  finishedAt: string | null;
}

export interface FakeRosterState {
  players: FakePlayer[];
  brackets: FakeBracket[];
  poolsByBracketId: Map<string, FakePool[]>;
  matchesByBracketId: Map<string, FakeMatch[]>;
  maximumBracketsPerPlayer: number | null;
  importPolicyConflictLineNumber: number | null;
  forfeitAwardedMatchCount: number;
  nextIdentifier: number;
}

const ID_PREFIX = '0190a1b2-c3d4-7e5f-8a6b-';
const MAXIMUM_POOL_SIZE = 4;
const SINGLE_POOL_MINIMUM = 2;
const POOLS_MINIMUM = 3;
const INVALID_DISTRIBUTION_PLAYER_COUNT = 5;
const MINIMUM_POOL_PLAYERS_AFTER_MOVE = 2;
const FIRST_LETTER_CODE = 65;
const MAXIMUM_IMPORT_LINE_COLUMNS = 4;

export function createFakeRosterState(overrides: Partial<FakeRosterState> = {}): FakeRosterState {
  return {
    players: [],
    brackets: [],
    poolsByBracketId: new Map(),
    matchesByBracketId: new Map(),
    maximumBracketsPerPlayer: null,
    forfeitAwardedMatchCount: 0,
    importPolicyConflictLineNumber: null,
    nextIdentifier: 1,
    ...overrides,
  };
}

/** Construit l'identifiant numéro `index`, valide pour le contrat d'identifiants. */
export function buildFakeEntityId(index: number): string {
  return `${ID_PREFIX}${String(index).padStart(12, '0')}`;
}

export function addFakePlayer(
  state: FakeRosterState,
  overrides: Partial<FakePlayer> = {},
): FakePlayer {
  const player: FakePlayer = {
    id: nextId(state),
    firstName: 'Lucas',
    lastName: 'Martin',
    rating: 0,
    globalStatus: 'PRESENT',
    bracketIds: [],
    ...overrides,
  };
  state.players.push(player);
  return player;
}

export function addFakeBracket(
  state: FakeRosterState,
  overrides: Partial<FakeBracket> = {},
): FakeBracket {
  const bracket: FakeBracket = {
    id: nextId(state),
    name: 'Seniors M',
    format: 'POULES_PUIS_TABLEAU',
    setsToWin: 3,
    pointsPerSet: 11,
    exclusiveGroup: null,
    poolPhase: {
      poolSize: 4,
      qualifiersPerPool: 2,
      hasConsolation: false,
      hasMainFullRanking: false,
      hasConsolationFullRanking: false,
    },
    status: 'BROUILLON',
    ...overrides,
  };
  state.brackets.push(bracket);
  return bracket;
}

function nextId(state: FakeRosterState): string {
  const identifier = buildFakeEntityId(state.nextIdentifier);
  state.nextIdentifier += 1;
  return identifier;
}

function apiError(status: number, error: string, violations?: string[]): FakeRosterResponse {
  return { status, body: { error, ...(violations ? { violations } : {}) } };
}

function toBracketView(state: FakeRosterState, bracket: FakeBracket) {
  return {
    ...bracket,
    registeredPlayerCount: state.players.filter((player) => player.bracketIds.includes(bracket.id))
      .length,
  };
}

function toBracketDetail(state: FakeRosterState, bracket: FakeBracket) {
  return {
    bracket: toBracketView(state, bracket),
    pools: state.poolsByBracketId.get(bracket.id) ?? [],
    matches: state.matchesByBracketId.get(bracket.id) ?? [],
  };
}

function discardPools(state: FakeRosterState, bracketId: string): void {
  state.poolsByBracketId.delete(bracketId);
  state.matchesByBracketId.delete(bracketId);
}

function findPlayer(state: FakeRosterState, playerId: string | undefined): FakePlayer | undefined {
  return state.players.find((player) => player.id === playerId);
}

function findBracket(
  state: FakeRosterState,
  bracketId: string | undefined,
): FakeBracket | undefined {
  return state.brackets.find((bracket) => bracket.id === bracketId);
}

function findRegistrationConflict(
  state: FakeRosterState,
  player: FakePlayer,
  bracket: FakeBracket,
): unknown {
  if (state.maximumBracketsPerPlayer !== null) {
    return player.bracketIds.length >= state.maximumBracketsPerPlayer
      ? { kind: 'MAX_BRACKETS_REACHED', maximumBracketsPerPlayer: state.maximumBracketsPerPlayer }
      : null;
  }
  const conflictingBracketIds = state.brackets
    .filter(
      (other) =>
        player.bracketIds.includes(other.id) &&
        bracket.exclusiveGroup !== null &&
        other.exclusiveGroup === bracket.exclusiveGroup,
    )
    .map((other) => other.id);
  return conflictingBracketIds.length > 0
    ? { kind: 'EXCLUSIVE_GROUP_CONFLICT', conflictingBracketIds }
    : null;
}

function validatePlayerBody(body: { firstName: string; lastName: string; rating?: number }) {
  return [
    ...(body.firstName.trim() === '' ? ['FIRST_NAME_REQUIRED'] : []),
    ...(body.lastName.trim() === '' ? ['LAST_NAME_REQUIRED'] : []),
    ...(body.rating !== undefined && (!Number.isInteger(body.rating) || body.rating < 0)
      ? ['RATING_INVALID']
      : []),
  ];
}

function handleCreatePlayer(state: FakeRosterState, body: unknown): FakeRosterResponse {
  const input = body as { firstName: string; lastName: string; rating?: number };
  const violations = validatePlayerBody(input);
  if (violations.length > 0) {
    return apiError(400, 'INVALID_PLAYER', violations);
  }
  const player = addFakePlayer(state, {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    rating: input.rating ?? 0,
  });
  return { status: 201, body: player };
}

function handleUpdatePlayer(
  state: FakeRosterState,
  player: FakePlayer,
  body: unknown,
): FakeRosterResponse {
  const input = body as { firstName: string; lastName: string; rating: number };
  const violations = validatePlayerBody(input);
  if (violations.length > 0) {
    return apiError(400, 'INVALID_PLAYER', violations);
  }
  Object.assign(player, {
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    rating: input.rating,
  });
  return { status: 200, body: player };
}

function isInStartedBracket(state: FakeRosterState, player: FakePlayer): boolean {
  return state.brackets.some(
    (bracket) => bracket.status === 'ACTIF' && player.bracketIds.includes(bracket.id),
  );
}

function handleDeletePlayer(state: FakeRosterState, player: FakePlayer): FakeRosterResponse {
  if (isInStartedBracket(state, player)) {
    return apiError(409, 'PLAYER_IN_STARTED_BRACKET');
  }
  player.bracketIds.forEach((bracketId) => discardPools(state, bracketId));
  state.players = state.players.filter((candidate) => candidate !== player);
  return { status: 204 };
}

function handleChangeStatus(
  state: FakeRosterState,
  player: FakePlayer,
  body: unknown,
): FakeRosterResponse {
  const { globalStatus } = body as { globalStatus: FakePlayer['globalStatus'] };
  player.globalStatus = globalStatus;
  const isForfeit = globalStatus === 'FORFAIT';
  return {
    status: 200,
    body: {
      player,
      forfeitCascade: {
        awardedMatchCount: isForfeit ? state.forfeitAwardedMatchCount : 0,
      },
    },
  };
}

function handleRegister(
  state: FakeRosterState,
  player: FakePlayer,
  body: unknown,
): FakeRosterResponse {
  const { bracketId, shouldForce } = body as { bracketId: string; shouldForce?: boolean };
  const bracket = findBracket(state, bracketId);
  if (bracket === undefined) {
    return apiError(404, 'BRACKET_NOT_FOUND');
  }
  if (bracket.status !== 'BROUILLON') {
    return apiError(409, 'BRACKET_NOT_EDITABLE');
  }
  if (player.bracketIds.includes(bracketId)) {
    return apiError(409, 'ALREADY_REGISTERED');
  }
  const conflict = findRegistrationConflict(state, player, bracket);
  if (conflict !== null && shouldForce !== true) {
    return { status: 409, body: { error: 'REGISTRATION_POLICY_CONFLICT', conflict } };
  }
  player.bracketIds.push(bracketId);
  discardPools(state, bracketId);
  return { status: 200, body: player };
}

function handleUnregister(
  state: FakeRosterState,
  player: FakePlayer,
  bracketId: string | undefined,
): FakeRosterResponse {
  const bracket = findBracket(state, bracketId);
  if (bracket === undefined) {
    return apiError(404, 'BRACKET_NOT_FOUND');
  }
  if (!player.bracketIds.includes(bracket.id)) {
    return apiError(404, 'NOT_REGISTERED');
  }
  if (bracket.status !== 'BROUILLON') {
    return apiError(409, 'BRACKET_NOT_EDITABLE');
  }
  player.bracketIds = player.bracketIds.filter((id) => id !== bracket.id);
  discardPools(state, bracket.id);
  return { status: 200, body: player };
}

function rejectImport(
  lineErrors: readonly FakeImportLineError[],
  hasOnlyForceableErrors: boolean,
): FakeRosterResponse {
  return {
    status: 422,
    body: { error: 'PLAYER_IMPORT_REJECTED', lineErrors, hasOnlyForceableErrors },
  };
}

function createImportedPlayers(state: FakeRosterState, dataLines: string[]): FakeRosterResponse {
  let registrationCount = 0;
  for (const line of dataLines) {
    const [lastName = '', firstName = '', rating = '0', bracketNames = ''] = line.split(';');
    const bracketIds = bracketNames
      .split(',')
      .map((name) => state.brackets.find((bracket) => bracket.name === name.trim())?.id)
      .filter((bracketId): bracketId is string => bracketId !== undefined);
    addFakePlayer(state, { firstName, lastName, rating: Number(rating) || 0, bracketIds });
    bracketIds.forEach((bracketId) => discardPools(state, bracketId));
    registrationCount += bracketIds.length;
  }
  return { status: 200, body: { createdPlayerCount: dataLines.length, registrationCount } };
}

function handleImport(state: FakeRosterState, body: unknown): FakeRosterResponse {
  const { csv, shouldForcePolicyConflicts } = body as {
    csv: string;
    shouldForcePolicyConflicts?: boolean;
  };
  if (state.importPolicyConflictLineNumber !== null && shouldForcePolicyConflicts !== true) {
    const conflict = {
      lineNumber: state.importPolicyConflictLineNumber,
      code: 'POLICY_CONFLICT',
      detail: 'MAX_BRACKETS_REACHED',
    };
    return rejectImport([conflict], true);
  }
  const lines = csv.split(/\r?\n/).filter((line) => line.trim() !== '');
  const dataLines = lines[0]?.toLowerCase().startsWith('nom') ? lines.slice(1) : lines;
  const lineErrors = dataLines.flatMap((line, index) =>
    line.split(';').length > MAXIMUM_IMPORT_LINE_COLUMNS
      ? [{ lineNumber: index + 1, code: 'COLUMN_COUNT_INVALID', detail: null }]
      : findUnknownBracketErrors(state, line, index + 1),
  );
  return lineErrors.length > 0
    ? rejectImport(lineErrors, false)
    : createImportedPlayers(state, dataLines);
}

interface FakeImportLineError {
  lineNumber: number;
  code: string;
  detail: string | null;
}

function findUnknownBracketErrors(
  state: FakeRosterState,
  line: string,
  lineNumber: number,
): FakeImportLineError[] {
  const bracketNames = (line.split(';')[3] ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');
  return bracketNames
    .filter((name) => !state.brackets.some((bracket) => bracket.name === name))
    .map((name) => ({ lineNumber, code: 'UNKNOWN_BRACKET', detail: name }));
}

function handlePlayers(
  state: FakeRosterState,
  request: FakeRosterRequest,
  segments: string[],
): FakeRosterResponse {
  const [playersSegment, subResource, bracketId] = segments;
  if (playersSegment === undefined) {
    return request.method === 'POST'
      ? handleCreatePlayer(state, request.body)
      : { status: 200, body: { players: state.players } };
  }
  if (playersSegment === 'import') {
    return handleImport(state, request.body);
  }
  const player = findPlayer(state, playersSegment);
  if (player === undefined) {
    return apiError(404, 'PLAYER_NOT_FOUND');
  }
  return handlePlayerAction(state, request, player, [subResource, bracketId]);
}

function handlePlayerAction(
  state: FakeRosterState,
  request: FakeRosterRequest,
  player: FakePlayer,
  [segment, bracketId]: (string | undefined)[],
): FakeRosterResponse {
  if (segment === undefined) {
    if (request.method === 'DELETE') {
      return handleDeletePlayer(state, player);
    }
    return request.method === 'PATCH'
      ? handleUpdatePlayer(state, player, request.body)
      : apiError(405, 'INVALID_REQUEST');
  }
  if (segment === 'status') {
    return handleChangeStatus(state, player, request.body);
  }
  if (segment === 'registrations') {
    return request.method === 'DELETE'
      ? handleUnregister(state, player, bracketId)
      : handleRegister(state, player, request.body);
  }
  return apiError(404, 'INVALID_REQUEST');
}

function validateBracketBody(body: FakeBracket): string[] {
  return [
    ...(body.name.trim() === '' ? ['NAME_REQUIRED'] : []),
    ...([1, 2, 3, 4].includes(body.setsToWin) ? [] : ['SETS_TO_WIN_INVALID']),
    ...([11, 15, 21].includes(body.pointsPerSet) ? [] : ['POINTS_PER_SET_INVALID']),
    ...(body.format === 'POULES_PUIS_TABLEAU' && body.poolPhase === null
      ? ['POOL_SETTINGS_REQUIRED']
      : []),
  ];
}

function handleSaveBracket(
  state: FakeRosterState,
  body: unknown,
  existing: FakeBracket | undefined,
): FakeRosterResponse {
  const input = body as FakeBracket;
  const violations = validateBracketBody(input);
  if (violations.length > 0) {
    return apiError(400, 'INVALID_BRACKET_CONFIGURATION', violations);
  }
  const isNameUsed = state.brackets.some(
    (bracket) => bracket !== existing && bracket.name.toLowerCase() === input.name.toLowerCase(),
  );
  if (isNameUsed) {
    return apiError(409, 'BRACKET_NAME_ALREADY_USED');
  }
  if (existing === undefined) {
    const created = addFakeBracket(state, { ...input, status: 'BROUILLON' });
    return { status: 201, body: toBracketView(state, created) };
  }
  if (existing.status !== 'BROUILLON') {
    return apiError(409, 'BRACKET_NOT_EDITABLE');
  }
  Object.assign(existing, { ...input, id: existing.id, status: existing.status });
  discardPools(state, existing.id);
  return { status: 200, body: toBracketView(state, existing) };
}

function handleBrackets(
  state: FakeRosterState,
  request: FakeRosterRequest,
  segments: string[],
): FakeRosterResponse {
  const [bracketId, action] = segments;
  if (bracketId === undefined) {
    return request.method === 'POST'
      ? handleSaveBracket(state, request.body, undefined)
      : { status: 200, body: { brackets: state.brackets.map((b) => toBracketView(state, b)) } };
  }
  const bracket = findBracket(state, bracketId);
  if (bracket === undefined) {
    return apiError(404, 'BRACKET_NOT_FOUND');
  }
  if (action === undefined) {
    return handleBracketResource(state, request, bracket);
  }
  return handleBracketAction(state, request, bracket, action);
}

function handleBracketResource(
  state: FakeRosterState,
  request: FakeRosterRequest,
  bracket: FakeBracket,
): FakeRosterResponse {
  if (request.method === 'PATCH') {
    return handleSaveBracket(state, request.body, bracket);
  }
  if (request.method !== 'DELETE') {
    return { status: 200, body: toBracketDetail(state, bracket) };
  }
  if (bracket.status !== 'BROUILLON') {
    return apiError(409, 'BRACKET_NOT_EDITABLE');
  }
  state.players.forEach((player) => {
    player.bracketIds = player.bracketIds.filter((id) => id !== bracket.id);
  });
  state.brackets = state.brackets.filter((candidate) => candidate !== bracket);
  discardPools(state, bracket.id);
  return { status: 204 };
}

function handleBracketAction(
  state: FakeRosterState,
  request: FakeRosterRequest,
  bracket: FakeBracket,
  action: string,
): FakeRosterResponse {
  if (bracket.status !== 'BROUILLON') {
    return apiError(409, 'BRACKET_NOT_EDITABLE');
  }
  if (action === 'pools/generate') {
    return handleGeneratePools(state, bracket);
  }
  if (action === 'pools/move') {
    return handleMove(state, bracket, request.body);
  }
  return handleStart(state, bracket);
}

function listPresentRegisteredPlayers(state: FakeRosterState, bracket: FakeBracket): FakePlayer[] {
  return state.players.filter(
    (player) => player.bracketIds.includes(bracket.id) && player.globalStatus === 'PRESENT',
  );
}

function handleGeneratePools(state: FakeRosterState, bracket: FakeBracket): FakeRosterResponse {
  if (bracket.format === 'TABLEAU_DIRECT') {
    return apiError(409, 'POOLS_NOT_GENERATABLE', ['FORMAT_HAS_NO_POOLS']);
  }
  const players = listPresentRegisteredPlayers(state, bracket);
  const minimum = bracket.format === 'POULE_UNIQUE' ? SINGLE_POOL_MINIMUM : POOLS_MINIMUM;
  if (players.length < minimum) {
    return apiError(409, 'POOLS_NOT_GENERATABLE', ['NOT_ENOUGH_PLAYERS']);
  }
  if (players.length === INVALID_DISTRIBUTION_PLAYER_COUNT && bracket.format !== 'POULE_UNIQUE') {
    return apiError(409, 'POOLS_NOT_GENERATABLE', ['NO_VALID_POOL_DISTRIBUTION']);
  }
  const poolCount =
    bracket.format === 'POULE_UNIQUE' ? 1 : Math.ceil(players.length / MAXIMUM_POOL_SIZE);
  const pools = Array.from({ length: poolCount }, (_unused, index) => ({
    id: nextId(state),
    name: String.fromCharCode(FIRST_LETTER_CODE + index),
    playerIds: players
      .filter((_player, playerIndex) => playerIndex % poolCount === index)
      .map((p) => p.id),
  }));
  state.poolsByBracketId.set(bracket.id, pools);
  state.matchesByBracketId.set(bracket.id, buildPoolMatches(state, pools));
  return { status: 200, body: toBracketDetail(state, bracket) };
}

function buildPoolMatches(state: FakeRosterState, pools: FakePool[]): FakeMatch[] {
  return pools
    .flatMap((pool) =>
      pool.playerIds.flatMap((player1Id, firstIndex) =>
        pool.playerIds.slice(firstIndex + 1).map((player2Id) => ({
          id: nextId(state),
          poolId: pool.id,
          position: 0,
          player1Id,
          player2Id,
          status: 'PRET' as const,
          winnerId: null,
          forfeitedPlayerId: null,
          tableNumber: null,
          sets: null,
          startedAt: null,
          submittedAt: null,
          finishedAt: null,
        })),
      ),
    )
    .map((match, index, matches) => ({
      ...match,
      position:
        matches.slice(0, index).filter((previous) => previous.poolId === match.poolId).length + 1,
    }));
}

function handleMove(
  state: FakeRosterState,
  bracket: FakeBracket,
  body: unknown,
): FakeRosterResponse {
  const { playerId, targetPoolId } = body as { playerId: string; targetPoolId: string };
  const pools = state.poolsByBracketId.get(bracket.id) ?? [];
  const source = pools.find((pool) => pool.playerIds.includes(playerId));
  const target = pools.find((pool) => pool.id === targetPoolId);
  const rejection = findMoveRejection(source, target);
  if (rejection !== null || source === undefined || target === undefined) {
    return apiError(409, 'POOL_MOVE_REJECTED', [rejection ?? 'PLAYER_NOT_FOUND']);
  }
  source.playerIds = source.playerIds.filter((id) => id !== playerId);
  target.playerIds.push(playerId);
  state.matchesByBracketId.set(bracket.id, buildPoolMatches(state, pools));
  return { status: 200, body: toBracketDetail(state, bracket) };
}

function findMoveRejection(
  source: FakePool | undefined,
  target: FakePool | undefined,
): string | null {
  if (source === undefined) {
    return 'PLAYER_NOT_FOUND';
  }
  if (target === undefined) {
    return 'TARGET_POOL_NOT_FOUND';
  }
  if (source === target) {
    return 'PLAYER_ALREADY_IN_TARGET_POOL';
  }
  return source.playerIds.length <= MINIMUM_POOL_PLAYERS_AFTER_MOVE
    ? 'SOURCE_POOL_TOO_SMALL'
    : null;
}

function handleStart(state: FakeRosterState, bracket: FakeBracket): FakeRosterResponse {
  const hasPools = (state.poolsByBracketId.get(bracket.id) ?? []).length > 0;
  if (!hasPools && bracket.format !== 'TABLEAU_DIRECT') {
    return apiError(409, 'POOLS_NOT_GENERATED');
  }
  bracket.status = 'ACTIF';
  return { status: 200, body: toBracketDetail(state, bracket) };
}

/**
 * Simule l'API d'administration des joueurs et des tableaux sur un état modifiable ;
 * retourne `null` pour une adresse qui ne la concerne pas.
 */
export function handleFakeRosterRequest(
  state: FakeRosterState,
  request: FakeRosterRequest,
): FakeRosterResponse | null {
  const match = /\/admin\/(players|brackets)((?:\/[^/?]+)*)$/.exec(request.path);
  if (match === null) {
    return null;
  }
  const segments = (match[2] ?? '').split('/').filter((segment) => segment !== '');
  if (match[1] === 'players') {
    return handlePlayers(state, request, segments);
  }
  const bracketSegments =
    segments.length > 1 ? [segments[0] ?? '', segments.slice(1).join('/')] : segments;
  return handleBrackets(state, request, bracketSegments);
}

/** Réserve un nouvel identifiant d'entité valide dans l'état simulé. */
export function allocateFakeEntityId(state: FakeRosterState): string {
  return nextId(state);
}
