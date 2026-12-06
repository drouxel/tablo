import type { BracketConfiguration, MultiBracketPolicy, ScoreEntryMode } from '@tablo/domain';
import { InMemoryTournamentStore, SequentialIdGenerator } from '../../tournaments/testing/fakes';
import { createBracket } from '../use-cases/bracket-use-cases';
import { createPlayer } from '../use-cases/player-use-cases';
import { generateBracketPools, startBracket } from '../use-cases/pool-use-cases';
import { registerPlayer } from '../use-cases/registration-use-cases';
import type { CompetitionRepositories } from '../ports/competition-ports';
import { InMemoryCompetitionStore } from './in-memory-competition-store';
import { MutableClock, RecordingEventBus } from './runtime-fakes';

export const TOURNAMENT_ID = 'tournament-1';

export const POOLS_THEN_BRACKET: BracketConfiguration = {
  name: 'Seniors M',
  format: 'POULES_PUIS_TABLEAU',
  setsToWin: 3,
  pointsPerSet: 11,
  exclusiveGroup: null,
  poolPhase: {
    poolSize: 3,
    qualifiersPerPool: 2,
    hasConsolation: false,
    hasMainFullRanking: false,
    hasConsolationFullRanking: false,
  },
};

export interface CompetitionContext {
  readonly tournamentId: string;
  readonly competition: InMemoryCompetitionStore;
  readonly repositories: CompetitionRepositories;
  readonly dependencies: {
    readonly unitOfWork: InMemoryCompetitionStore;
    readonly idGenerator: SequentialIdGenerator;
    readonly random: () => number;
    readonly eventBus: RecordingEventBus;
    readonly clock: MutableClock;
  };
  readonly eventBus: RecordingEventBus;
  readonly clock: MutableClock;
}

async function createTournamentStore(
  multiBracketPolicy: MultiBracketPolicy,
  scoreEntryMode: ScoreEntryMode,
): Promise<InMemoryTournamentStore> {
  const tournaments = new InMemoryTournamentStore();
  await tournaments.createWithTables({
    id: TOURNAMENT_ID,
    name: 'Tournoi',
    date: '2026-11-28',
    multiBracketPolicy,
    scoreEntryMode,
    refereePinHash: 'hashed:2468',
    tableNumbers: [1, 2],
  });
  return tournaments;
}

export async function createCompetitionContext(
  multiBracketPolicy: MultiBracketPolicy = { kind: 'UNLIMITED' },
  scoreEntryMode: ScoreEntryMode = 'QR_CODE',
): Promise<CompetitionContext> {
  const competition = new InMemoryCompetitionStore(
    await createTournamentStore(multiBracketPolicy, scoreEntryMode),
  );
  const eventBus = new RecordingEventBus();
  const clock = new MutableClock();
  const dependencies = {
    unitOfWork: competition,
    idGenerator: new SequentialIdGenerator('id'),
    random: () => 0.999,
    eventBus,
    clock,
  };
  return {
    tournamentId: TOURNAMENT_ID,
    competition,
    repositories: competition.repositories,
    dependencies,
    eventBus,
    clock,
  };
}

export async function addBracket(
  context: CompetitionContext,
  overrides: Partial<BracketConfiguration> = {},
) {
  return createBracket(context.dependencies, context.tournamentId, {
    ...POOLS_THEN_BRACKET,
    ...overrides,
  });
}

/** Crée `count` joueurs de niveau décroissant (1000, 900, ...) inscrits au tableau. */
export async function addRegisteredPlayers(
  context: CompetitionContext,
  bracketId: string,
  count: number,
) {
  const players = [];
  for (let index = 0; index < count; index += 1) {
    const player = await createPlayer(context.dependencies, context.tournamentId, {
      firstName: `Prenom${index + 1}`,
      lastName: `Nom${index + 1}`,
      rating: 1000 - index * 10,
    });
    await registerPlayer(context.dependencies, context.tournamentId, player.id, bracketId, false);
    players.push(player);
  }
  return players;
}

/** Crée un tableau lancé (poules générées puis validées) avec `playerCount` joueurs inscrits. */
export async function startBracketWithPlayers(context: CompetitionContext, playerCount: number) {
  const bracket = await addBracket(context);
  const players = await addRegisteredPlayers(context, bracket.id, playerCount);
  await generateBracketPools(context.dependencies, context.tournamentId, bracket.id);
  const detail = await startBracket(context.dependencies, context.tournamentId, bracket.id);
  context.eventBus.clear();
  return { bracket, players, matches: detail.matches };
}
