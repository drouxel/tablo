import fastifyRateLimit from '@fastify/rate-limit';
import {
  assignMatchToTable,
  authorizeReferee,
  cancelMatchCall,
  changePlayerStatus,
  correctMatchResult,
  declareMatchForfeit,
  generateFinalPhase,
  getActiveTableMatch,
  getBracketRanking,
  getFinalPhase,
  getLiveView,
  getPublicMatch,
  getRoomView,
  getTournamentRankings,
  moveMatchToTable,
  rejectMatchScore,
  resetFinalPhase,
  setPoolTieOrder,
  submitMatchScore,
  validateMatch,
  createBracket,
  createPlayer,
  createTournament,
  deleteBracket,
  deletePlayer,
  generateBracketPools,
  getBracketDetail,
  getTournamentAdminView,
  getTournamentPublicInfo,
  importPlayers,
  listBrackets,
  listPlayers,
  loginReferee,
  movePlayerBetweenBracketPools,
  registerPlayer,
  startBracket,
  unregisterPlayer,
  updateBracket,
  updatePlayer,
  updateTournamentPublicBaseUrl,
  type ClockPort,
  type MatchCommandDependencies,
  type CompetitionRepositories,
  type IdGeneratorPort,
  type RealtimeEventBusPort,
  type TournamentUnitOfWorkPort,
} from '@tablo/application';
import type { RandomNumberSource } from '@tablo/domain';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import type { DatabaseSchema } from './infrastructure/database/database-schema';
import { KyselyHealthProbe } from './infrastructure/database/kysely-health-probe';
import {
  KyselyTournamentUnitOfWork,
  buildCompetitionRepositories,
} from './infrastructure/competition/kysely-tournament-unit-of-work';
import { Argon2PinHasher } from './infrastructure/security/argon2-pin-hasher';
import { JoseRefereeAccessTokenService } from './infrastructure/security/jose-referee-access-token-service';
import { KyselyTournamentRepository } from './infrastructure/tournaments/kysely-tournament-repository';
import { UuidV7IdGenerator } from './infrastructure/tournaments/uuid-v7-id-generator';
import type {
  BracketUseCases,
  CompetitionUseCases,
  PlayerUseCases,
  PoolUseCases,
} from './presentation/http/competition-use-cases';
import { registerErrorHandler } from './presentation/http/http-errors';
import {
  registerAdminArea,
  type AdminRouteRegistrar,
} from './presentation/http/register-admin-area';
import { registerBracketRoutes } from './presentation/http/register-bracket-routes';
import { registerHealthRoute } from './presentation/http/register-health-route';
import { registerPlayerRoutes } from './presentation/http/register-player-routes';
import {
  registerAdminEventsRoute,
  registerPublicEventsRoute,
  type EventStreamRouteOptions,
} from './presentation/http/register-event-stream-routes';
import {
  registerPublicMatchRoutes,
  registerRoomRoutes,
} from './presentation/http/register-match-routes';
import type { FinalPhaseUseCases } from './presentation/http/final-phase-use-cases';
import { registerFinalPhaseRoutes } from './presentation/http/register-final-phase-routes';
import type { MatchUseCases } from './presentation/http/match-use-cases';
import {
  registerTournamentAdminRoutes,
  registerTournamentRoutes,
  type RateLimitSetting,
} from './presentation/http/register-tournament-routes';
import { registerWebApplication } from './presentation/http/register-web-application';
import type { TournamentUseCases } from './presentation/http/tournament-use-cases';

export interface ServerDependencies {
  readonly database: Kysely<DatabaseSchema>;
  readonly realtimeEventBus: RealtimeEventBusPort;
  readonly heartbeatIntervalMilliseconds: number;
  readonly webDistDirectory: string | undefined;
  readonly isLoggingEnabled: boolean;
  readonly jwtSecret: string;
  readonly instanceCreationKey: string | undefined;
  readonly defaultPublicBaseUrl: string | undefined;
  readonly creationRateLimit: RateLimitSetting;
  readonly loginRateLimit: RateLimitSetting;
  readonly random: RandomNumberSource;
  readonly clock: ClockPort;
  readonly submitScoreRateLimit: RateLimitSetting;
}

/** Assemble les adaptateurs, les cas d'usage et les routes dans un serveur Fastify prêt à écouter. */
export async function createServer(dependencies: ServerDependencies): Promise<FastifyInstance> {
  const server = Fastify({ logger: dependencies.isLoggingEnabled });
  registerErrorHandler(server);
  await server.register(fastifyRateLimit, { global: false });

  registerApiRoutes(server, dependencies);
  if (dependencies.webDistDirectory !== undefined) {
    await registerWebApplication(server, dependencies.webDistDirectory);
  }
  return server;
}

function registerApiRoutes(server: FastifyInstance, dependencies: ServerDependencies): void {
  const tournamentUseCases = buildTournamentUseCases(dependencies);
  const matchUseCases = buildMatchUseCases(dependencies);
  const eventStreamOptions = buildEventStreamOptions(dependencies);

  registerHealthRoute(server, new KyselyHealthProbe(dependencies.database));
  registerPublicEventsRoute(server, eventStreamOptions);
  registerPublicMatchRoutes(server, {
    useCases: matchUseCases,
    submitScoreRateLimit: dependencies.submitScoreRateLimit,
  });
  registerTournamentRoutes(server, {
    useCases: tournamentUseCases,
    instanceCreationKey: dependencies.instanceCreationKey,
    creationRateLimit: dependencies.creationRateLimit,
    loginRateLimit: dependencies.loginRateLimit,
  });
  registerAdminArea(server, {
    authorizeReferee: (tournamentId, token) =>
      tournamentUseCases.authorizeReferee(tournamentId, token),
    registrars: buildAdminRegistrars(dependencies, tournamentUseCases, matchUseCases),
  });
}

function buildAdminRegistrars(
  dependencies: ServerDependencies,
  tournamentUseCases: TournamentUseCases,
  matchUseCases: MatchUseCases,
): AdminRouteRegistrar[] {
  const competitionUseCases = buildCompetitionUseCases(dependencies);
  const finalPhaseUseCases = buildFinalPhaseUseCases(dependencies);
  const eventStreamOptions = buildEventStreamOptions(dependencies);
  return [
    (adminScope) => registerTournamentAdminRoutes(adminScope, tournamentUseCases),
    (adminScope) => registerPlayerRoutes(adminScope, competitionUseCases),
    (adminScope) => registerBracketRoutes(adminScope, competitionUseCases),
    (adminScope) => registerRoomRoutes(adminScope, matchUseCases),
    (adminScope) => registerFinalPhaseRoutes(adminScope, finalPhaseUseCases),
    (adminScope) => registerAdminEventsRoute(adminScope, eventStreamOptions),
  ];
}

function buildEventStreamOptions(dependencies: ServerDependencies): EventStreamRouteOptions {
  return {
    realtimeEventBus: dependencies.realtimeEventBus,
    heartbeatIntervalMilliseconds: dependencies.heartbeatIntervalMilliseconds,
  };
}

function buildTournamentUseCases(dependencies: ServerDependencies): TournamentUseCases {
  const repository = new KyselyTournamentRepository(dependencies.database);
  const accessTokenService = new JoseRefereeAccessTokenService(dependencies.jwtSecret);
  const pinHasher = new Argon2PinHasher();
  return {
    ...buildAccessUseCases(repository, accessTokenService, pinHasher),
    ...buildTournamentQueryUseCases(repository, dependencies.defaultPublicBaseUrl),
  };
}

function buildAccessUseCases(
  repository: KyselyTournamentRepository,
  accessTokenService: JoseRefereeAccessTokenService,
  pinHasher: Argon2PinHasher,
): Pick<TournamentUseCases, 'createTournament' | 'loginReferee' | 'authorizeReferee'> {
  return {
    createTournament: (command) =>
      createTournament(
        {
          tournamentWritePort: repository,
          pinHasher,
          accessTokenIssuer: accessTokenService,
          idGenerator: new UuidV7IdGenerator(),
        },
        command,
      ),
    loginReferee: (tournamentId, pin) =>
      loginReferee(
        { tournamentReadPort: repository, pinHasher, accessTokenIssuer: accessTokenService },
        tournamentId,
        pin,
      ),
    authorizeReferee: (tournamentId, token) =>
      authorizeReferee(
        { tournamentReadPort: repository, accessTokenVerifier: accessTokenService },
        tournamentId,
        token,
      ),
  };
}

function buildTournamentQueryUseCases(
  repository: KyselyTournamentRepository,
  defaultPublicBaseUrl: string | undefined,
): Pick<
  TournamentUseCases,
  'getTournamentPublicInfo' | 'getTournamentAdminView' | 'updateTournamentPublicBaseUrl'
> {
  const adminViewDependencies = { tournamentReadPort: repository, defaultPublicBaseUrl };
  return {
    getTournamentPublicInfo: (tournamentId) => getTournamentPublicInfo(repository, tournamentId),
    getTournamentAdminView: (tournamentId) =>
      getTournamentAdminView(adminViewDependencies, tournamentId),
    updateTournamentPublicBaseUrl: (tournamentId, publicBaseUrl) =>
      updateTournamentPublicBaseUrl(
        { ...adminViewDependencies, tournamentWritePort: repository },
        tournamentId,
        publicBaseUrl,
      ),
  };
}

function buildCompetitionUseCases(dependencies: ServerDependencies): CompetitionUseCases {
  const unitOfWork = new KyselyTournamentUnitOfWork(dependencies.database);
  const readRepositories = buildCompetitionRepositories(dependencies.database);
  const idGenerator = new UuidV7IdGenerator();
  return {
    ...buildPlayerUseCases(unitOfWork, readRepositories, idGenerator, dependencies),
    ...buildBracketUseCases(unitOfWork, readRepositories, idGenerator),
    ...buildPoolUseCases(unitOfWork, idGenerator, dependencies),
  };
}

function buildPlayerUseCases(
  unitOfWork: TournamentUnitOfWorkPort,
  readRepositories: CompetitionRepositories,
  idGenerator: IdGeneratorPort,
  runtime: Pick<ServerDependencies, 'realtimeEventBus' | 'clock'>,
): PlayerUseCases {
  const playerDependencies = { unitOfWork, idGenerator };
  const statusDependencies = {
    unitOfWork,
    eventBus: runtime.realtimeEventBus,
    clock: runtime.clock,
  };
  return {
    listPlayers: (tournamentId) => listPlayers(readRepositories, tournamentId),
    createPlayer: (tournamentId, input) => createPlayer(playerDependencies, tournamentId, input),
    updatePlayer: (tournamentId, playerId, input) =>
      updatePlayer(playerDependencies, tournamentId, playerId, input),
    deletePlayer: (tournamentId, playerId) =>
      deletePlayer(playerDependencies, tournamentId, playerId),
    changePlayerStatus: (tournamentId, playerId, globalStatus) =>
      changePlayerStatus(statusDependencies, tournamentId, playerId, globalStatus),
    registerPlayer: (tournamentId, playerId, bracketId, shouldForce) =>
      registerPlayer({ unitOfWork }, tournamentId, playerId, bracketId, shouldForce),
    unregisterPlayer: (tournamentId, playerId, bracketId) =>
      unregisterPlayer({ unitOfWork }, tournamentId, playerId, bracketId),
    importPlayers: (tournamentId, rows, shouldForcePolicyConflicts) =>
      importPlayers(playerDependencies, tournamentId, rows, shouldForcePolicyConflicts),
  };
}

function buildBracketUseCases(
  unitOfWork: TournamentUnitOfWorkPort,
  readRepositories: CompetitionRepositories,
  idGenerator: IdGeneratorPort,
): BracketUseCases {
  const bracketDependencies = { unitOfWork, idGenerator };
  return {
    listBrackets: (tournamentId) => listBrackets(readRepositories, tournamentId),
    getBracketDetail: (tournamentId, bracketId) =>
      getBracketDetail(readRepositories, tournamentId, bracketId),
    createBracket: (tournamentId, configuration) =>
      createBracket(bracketDependencies, tournamentId, configuration),
    updateBracket: (tournamentId, bracketId, configuration) =>
      updateBracket(bracketDependencies, tournamentId, bracketId, configuration),
    deleteBracket: (tournamentId, bracketId) =>
      deleteBracket(bracketDependencies, tournamentId, bracketId),
  };
}

function buildPoolUseCases(
  unitOfWork: TournamentUnitOfWorkPort,
  idGenerator: IdGeneratorPort,
  runtime: Pick<ServerDependencies, 'random' | 'realtimeEventBus'>,
): PoolUseCases {
  const poolDependencies = { unitOfWork, idGenerator, random: runtime.random };
  return {
    generateBracketPools: (tournamentId, bracketId) =>
      generateBracketPools(poolDependencies, tournamentId, bracketId),
    movePlayerBetweenBracketPools: (tournamentId, bracketId, playerId, targetPoolId) =>
      movePlayerBetweenBracketPools(
        poolDependencies,
        tournamentId,
        bracketId,
        playerId,
        targetPoolId,
      ),
    startBracket: (tournamentId, bracketId) =>
      startBracket(
        { unitOfWork, eventBus: runtime.realtimeEventBus, idGenerator, random: runtime.random },
        tournamentId,
        bracketId,
      ),
  };
}

function buildFinalPhaseUseCases(dependencies: ServerDependencies): FinalPhaseUseCases {
  const readRepositories = buildCompetitionRepositories(dependencies.database);
  const finalPhaseDependencies = {
    unitOfWork: new KyselyTournamentUnitOfWork(dependencies.database),
    idGenerator: new UuidV7IdGenerator(),
    eventBus: dependencies.realtimeEventBus,
    clock: dependencies.clock,
  };
  return {
    getFinalPhase: (tournamentId, bracketId) =>
      getFinalPhase(readRepositories, tournamentId, bracketId),
    generateFinalPhase: (tournamentId, bracketId) =>
      generateFinalPhase(finalPhaseDependencies, tournamentId, bracketId),
    resetFinalPhase: (tournamentId, bracketId) =>
      resetFinalPhase(finalPhaseDependencies, tournamentId, bracketId),
    setPoolTieOrder: (tournamentId, bracketId, poolId, playerIds) =>
      setPoolTieOrder(finalPhaseDependencies, tournamentId, bracketId, poolId, playerIds),
    getBracketRanking: (tournamentId, bracketId) =>
      getBracketRanking(readRepositories, tournamentId, bracketId),
    getTournamentRankings: (tournamentId) => getTournamentRankings(readRepositories, tournamentId),
  };
}

function buildMatchUseCases(dependencies: ServerDependencies): MatchUseCases {
  const readRepositories = buildCompetitionRepositories(dependencies.database);
  const commandDependencies = {
    unitOfWork: new KyselyTournamentUnitOfWork(dependencies.database),
    eventBus: dependencies.realtimeEventBus,
    clock: dependencies.clock,
  };
  return {
    ...buildMatchQueries(readRepositories, dependencies.clock),
    ...buildMatchCommands(commandDependencies),
  };
}

type MatchQueries = Pick<
  MatchUseCases,
  'getRoomView' | 'getActiveTableMatch' | 'getPublicMatch' | 'getLiveView'
>;

function buildMatchQueries(
  readRepositories: CompetitionRepositories,
  clock: ClockPort,
): MatchQueries {
  return {
    getLiveView: (tournamentId) =>
      getLiveView({ repositories: readRepositories, clock }, tournamentId),
    getRoomView: (tournamentId) => getRoomView(readRepositories, tournamentId),
    getActiveTableMatch: (tournamentId, tableNumber) =>
      getActiveTableMatch(readRepositories, tournamentId, tableNumber),
    getPublicMatch: (tournamentId, matchId) =>
      getPublicMatch(readRepositories, tournamentId, matchId),
  };
}

function buildMatchCommands(
  commandDependencies: MatchCommandDependencies,
): Omit<MatchUseCases, keyof MatchQueries> {
  return {
    assignMatchToTable: (tournamentId, matchId, tableNumber) =>
      assignMatchToTable(commandDependencies, tournamentId, matchId, tableNumber),
    cancelMatchCall: (tournamentId, matchId) =>
      cancelMatchCall(commandDependencies, tournamentId, matchId),
    moveMatchToTable: (tournamentId, matchId, tableNumber) =>
      moveMatchToTable(commandDependencies, tournamentId, matchId, tableNumber),
    rejectMatchScore: (tournamentId, matchId) =>
      rejectMatchScore(commandDependencies, tournamentId, matchId),
    validateMatch: (tournamentId, matchId, sets) =>
      validateMatch(commandDependencies, tournamentId, matchId, sets),
    correctMatchResult: (tournamentId, matchId, sets, isInvalidationConfirmed) =>
      correctMatchResult(commandDependencies, tournamentId, matchId, sets, isInvalidationConfirmed),
    declareMatchForfeit: (tournamentId, matchId, forfeitedPlayerId) =>
      declareMatchForfeit(commandDependencies, tournamentId, matchId, forfeitedPlayerId),
    submitMatchScore: (tournamentId, matchId, sets) =>
      submitMatchScore(commandDependencies, tournamentId, matchId, sets),
  };
}
