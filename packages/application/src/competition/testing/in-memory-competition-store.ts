import type {
  BracketConfiguration,
  BracketStatus,
  PlayerGlobalStatus,
  PlayerIdentity,
} from '@tablo/domain';
import type { TableRecord, TableStatus } from '../../tournaments/ports/tournament-ports';
import type { InMemoryTournamentStore } from '../../tournaments/testing/fakes';
import type {
  BracketRecord,
  BracketRepository,
  CompetitionRepositories,
  DomainEventJournalPort,
  JournalEntry,
  KnockoutEntrantRecord,
  KnockoutEntrantRepository,
  NewTreeMatch,
  MatchRecord,
  MatchRepository,
  MatchUpdate,
  NewMatch,
  NewPlayer,
  NewPlayerWithRegistrations,
  NewPool,
  PlayerRecord,
  PlayerRepository,
  PoolContentUpdate,
  PoolRecord,
  PoolRepository,
  RegistrationRepository,
  TableRepository,
  TournamentUnitOfWorkPort,
} from '../ports/competition-ports';

interface StoredPlayer extends PlayerIdentity {
  id: string;
  globalStatus: PlayerGlobalStatus;
}

interface StoredBracket {
  id: string;
  configuration: BracketConfiguration;
  status: BracketStatus;
}

interface StoredPool extends PoolRecord {
  bracketId: string;
}

type StoredMatch = MatchRecord;

interface State {
  players: StoredPlayer[];
  registrations: Set<string>;
  brackets: StoredBracket[];
  pools: StoredPool[];
  matches: StoredMatch[];
  knockoutEntrants: (KnockoutEntrantRecord & { bracketId: string })[];
}

const registrationKey = (playerId: string, bracketId: string) => `${playerId}|${bracketId}`;

function toNewMatchRecord(match: NewMatch, bracketId: string): StoredMatch {
  return {
    id: match.id,
    bracketId,
    phase: 'POOL',
    poolId: match.poolId,
    nodeKey: null,
    roundName: null,
    position: match.position,
    player1Id: match.player1Id,
    player2Id: match.player2Id,
    status: 'PRET',
    tableNumber: null,
    sets: null,
    winnerId: null,
    forfeitedPlayerId: null,
    startedAt: null,
    submittedAt: null,
    finishedAt: null,
  };
}

class InMemoryPlayers implements PlayerRepository {
  constructor(private readonly state: State) {}

  findById(_tournamentId: string, playerId: string): Promise<PlayerRecord | undefined> {
    const player = this.state.players.find((candidate) => candidate.id === playerId);
    return Promise.resolve(player === undefined ? undefined : this.toRecord(player));
  }

  listByTournament(): Promise<PlayerRecord[]> {
    return Promise.resolve(this.state.players.map((player) => this.toRecord(player)));
  }

  listRegisteredInBracket(_tournamentId: string, bracketId: string): Promise<PlayerRecord[]> {
    return Promise.resolve(
      this.state.players
        .filter((player) => this.state.registrations.has(registrationKey(player.id, bracketId)))
        .map((player) => this.toRecord(player)),
    );
  }

  create(_tournamentId: string, player: NewPlayer): Promise<void> {
    this.state.players.push({ ...player, globalStatus: 'PRESENT' });
    return Promise.resolve();
  }

  createManyWithRegistrations(
    _tournamentId: string,
    players: readonly NewPlayerWithRegistrations[],
  ): Promise<void> {
    for (const { bracketIds, ...player } of players) {
      this.state.players.push({ ...player, globalStatus: 'PRESENT' });
      bracketIds.forEach((bracketId) =>
        this.state.registrations.add(registrationKey(player.id, bracketId)),
      );
    }
    return Promise.resolve();
  }

  updateIdentity(_tournamentId: string, playerId: string, identity: PlayerIdentity): Promise<void> {
    const player = this.state.players.find((candidate) => candidate.id === playerId);
    Object.assign(player ?? {}, identity);
    return Promise.resolve();
  }

  updateGlobalStatus(
    _tournamentId: string,
    playerId: string,
    globalStatus: PlayerGlobalStatus,
  ): Promise<void> {
    const player = this.state.players.find((candidate) => candidate.id === playerId);
    Object.assign(player ?? {}, { globalStatus });
    return Promise.resolve();
  }

  delete(_tournamentId: string, playerId: string): Promise<void> {
    this.state.players = this.state.players.filter((player) => player.id !== playerId);
    this.state.registrations = new Set(
      [...this.state.registrations].filter((key) => !key.startsWith(`${playerId}|`)),
    );
    return Promise.resolve();
  }

  private toRecord(player: StoredPlayer): PlayerRecord {
    return {
      ...player,
      bracketIds: this.state.brackets
        .filter((bracket) => this.state.registrations.has(registrationKey(player.id, bracket.id)))
        .map((bracket) => bracket.id),
    };
  }
}

class InMemoryRegistrations implements RegistrationRepository {
  constructor(private readonly state: State) {}

  add(_tournamentId: string, playerId: string, bracketId: string): Promise<void> {
    this.state.registrations.add(registrationKey(playerId, bracketId));
    return Promise.resolve();
  }

  remove(_tournamentId: string, playerId: string, bracketId: string): Promise<void> {
    this.state.registrations.delete(registrationKey(playerId, bracketId));
    return Promise.resolve();
  }
}

class InMemoryBrackets implements BracketRepository {
  constructor(private readonly state: State) {}

  findById(_tournamentId: string, bracketId: string): Promise<BracketRecord | undefined> {
    const bracket = this.state.brackets.find((candidate) => candidate.id === bracketId);
    return Promise.resolve(bracket === undefined ? undefined : this.toRecord(bracket));
  }

  listByTournament(): Promise<BracketRecord[]> {
    return Promise.resolve(this.state.brackets.map((bracket) => this.toRecord(bracket)));
  }

  create(
    _tournamentId: string,
    bracketId: string,
    configuration: BracketConfiguration,
  ): Promise<void> {
    this.state.brackets.push({ id: bracketId, configuration, status: 'BROUILLON' });
    return Promise.resolve();
  }

  update(
    _tournamentId: string,
    bracketId: string,
    configuration: BracketConfiguration,
  ): Promise<void> {
    const bracket = this.state.brackets.find((candidate) => candidate.id === bracketId);
    Object.assign(bracket ?? {}, { configuration });
    return Promise.resolve();
  }

  updateStatus(_tournamentId: string, bracketId: string, status: BracketStatus): Promise<void> {
    const bracket = this.state.brackets.find((candidate) => candidate.id === bracketId);
    Object.assign(bracket ?? {}, { status });
    return Promise.resolve();
  }

  delete(_tournamentId: string, bracketId: string): Promise<void> {
    this.state.brackets = this.state.brackets.filter((bracket) => bracket.id !== bracketId);
    this.state.pools = this.state.pools.filter((pool) => pool.bracketId !== bracketId);
    this.state.matches = this.state.matches.filter((match) => match.bracketId !== bracketId);
    this.state.registrations = new Set(
      [...this.state.registrations].filter((key) => !key.endsWith(`|${bracketId}`)),
    );
    return Promise.resolve();
  }

  private toRecord(bracket: StoredBracket): BracketRecord {
    const registeredPlayerCount = this.state.players.filter((player) =>
      this.state.registrations.has(registrationKey(player.id, bracket.id)),
    ).length;
    return {
      ...bracket.configuration,
      id: bracket.id,
      status: bracket.status,
      registeredPlayerCount,
    };
  }
}

class InMemoryPools implements PoolRepository {
  constructor(private readonly state: State) {}

  listByBracket(_tournamentId: string, bracketId: string): Promise<PoolRecord[]> {
    return Promise.resolve(
      this.state.pools
        .filter((pool) => pool.bracketId === bracketId)
        .map(({ id, name, playerIds, tieOrder }) => ({ id, name, playerIds, tieOrder })),
    );
  }

  replacePools(_tournamentId: string, bracketId: string, pools: readonly NewPool[]): Promise<void> {
    this.state.pools = this.state.pools.filter((pool) => pool.bracketId !== bracketId);
    this.state.matches = this.state.matches.filter((match) => match.bracketId !== bracketId);
    for (const pool of pools) {
      this.state.pools.push({
        id: pool.id,
        name: pool.name,
        playerIds: pool.playerIds,
        tieOrder: [],
        bracketId,
      });
      this.state.matches.push(...pool.matches.map((match) => toNewMatchRecord(match, bracketId)));
    }
    return Promise.resolve();
  }

  setTieOrder(_tournamentId: string, poolId: string, playerIds: readonly string[]): Promise<void> {
    this.state.pools = this.state.pools.map((pool) =>
      pool.id === poolId ? { ...pool, tieOrder: playerIds } : pool,
    );
    return Promise.resolve();
  }

  replacePoolContents(
    _tournamentId: string,
    bracketId: string,
    updates: readonly PoolContentUpdate[],
  ): Promise<void> {
    for (const update of updates) {
      this.state.pools = this.state.pools.map((pool) =>
        pool.id === update.poolId ? { ...pool, playerIds: update.playerIds, tieOrder: [] } : pool,
      );
      this.state.matches = this.state.matches.filter((match) => match.poolId !== update.poolId);
      this.state.matches.push(...update.matches.map((match) => toNewMatchRecord(match, bracketId)));
    }
    return Promise.resolve();
  }
}

class InMemoryMatches implements MatchRepository {
  constructor(private readonly state: State) {}

  findById(_tournamentId: string, matchId: string): Promise<MatchRecord | undefined> {
    return Promise.resolve(this.state.matches.find((match) => match.id === matchId));
  }

  listByBracket(_tournamentId: string, bracketId: string): Promise<MatchRecord[]> {
    return Promise.resolve(this.state.matches.filter((match) => match.bracketId === bracketId));
  }

  listInActiveBrackets(): Promise<MatchRecord[]> {
    const activeBracketIds = this.state.brackets
      .filter((bracket) => bracket.status === 'ACTIF')
      .map((bracket) => bracket.id);
    return Promise.resolve(
      this.state.matches.filter((match) => activeBracketIds.includes(match.bracketId)),
    );
  }

  save(_tournamentId: string, matchId: string, update: MatchUpdate): Promise<void> {
    this.state.matches = this.state.matches.map((match) =>
      match.id === matchId ? { ...match, ...update } : match,
    );
    return Promise.resolve();
  }

  insertTreeMatches(
    _tournamentId: string,
    bracketId: string,
    matches: readonly NewTreeMatch[],
  ): Promise<void> {
    this.state.matches.push(
      ...matches.map((match): StoredMatch => ({
        id: match.id,
        bracketId,
        phase: match.phase,
        poolId: null,
        nodeKey: match.nodeKey,
        roundName: match.roundName,
        position: match.position,
        player1Id: match.player1Id,
        player2Id: match.player2Id,
        status: match.status,
        tableNumber: null,
        sets: null,
        winnerId: null,
        forfeitedPlayerId: null,
        startedAt: null,
        submittedAt: null,
        finishedAt: null,
      })),
    );
    return Promise.resolve();
  }

  deleteTreeMatches(_tournamentId: string, bracketId: string): Promise<void> {
    this.state.matches = this.state.matches.filter(
      (match) => match.bracketId !== bracketId || match.phase === 'POOL',
    );
    return Promise.resolve();
  }
}

class InMemoryKnockoutEntrants implements KnockoutEntrantRepository {
  constructor(private readonly state: State) {}

  listByBracket(_tournamentId: string, bracketId: string): Promise<KnockoutEntrantRecord[]> {
    return Promise.resolve(
      this.state.knockoutEntrants
        .filter((entrant) => entrant.bracketId === bracketId)
        .map(({ tree, seedIndex, playerId, poolId }) => ({ tree, seedIndex, playerId, poolId })),
    );
  }

  replace(
    _tournamentId: string,
    bracketId: string,
    entrants: readonly KnockoutEntrantRecord[],
  ): Promise<void> {
    this.state.knockoutEntrants = [
      ...this.state.knockoutEntrants.filter((entrant) => entrant.bracketId !== bracketId),
      ...entrants.map((entrant) => ({ ...entrant, bracketId })),
    ];
    return Promise.resolve();
  }
}

class InMemoryTables implements TableRepository {
  constructor(private readonly tournaments: InMemoryTournamentStore) {}

  find(tournamentId: string, tableNumber: number): Promise<TableRecord | undefined> {
    return Promise.resolve(
      this.tournaments.tables.get(tournamentId)?.find((table) => table.number === tableNumber),
    );
  }

  occupy(tournamentId: string, tableNumber: number): Promise<void> {
    return this.setStatus(tournamentId, tableNumber, 'OCCUPEE');
  }

  release(tournamentId: string, tableNumber: number): Promise<void> {
    return this.setStatus(tournamentId, tableNumber, 'LIBRE');
  }

  private setStatus(tournamentId: string, tableNumber: number, status: TableStatus): Promise<void> {
    const tables = this.tournaments.tables.get(tournamentId) ?? [];
    const index = tables.findIndex((table) => table.number === tableNumber);
    tables[index] = { number: tableNumber, status };
    return Promise.resolve();
  }
}

class InMemoryJournal implements DomainEventJournalPort {
  readonly entries: JournalEntry[] = [];

  append(_tournamentId: string, entries: readonly JournalEntry[]): Promise<void> {
    this.entries.push(...entries);
    return Promise.resolve();
  }
}

/** Implémentation en mémoire de tous les ports du module compétition, pour les tests des cas d'usage. */
export class InMemoryCompetitionStore implements TournamentUnitOfWorkPort {
  private readonly state: State = {
    players: [],
    registrations: new Set(),
    brackets: [],
    pools: [],
    matches: [],
    knockoutEntrants: [],
  };

  readonly repositories: CompetitionRepositories;
  readonly journal = new InMemoryJournal();

  constructor(tournaments: InMemoryTournamentStore) {
    this.repositories = {
      tournaments,
      players: new InMemoryPlayers(this.state),
      registrations: new InMemoryRegistrations(this.state),
      brackets: new InMemoryBrackets(this.state),
      pools: new InMemoryPools(this.state),
      matches: new InMemoryMatches(this.state),
      knockoutEntrants: new InMemoryKnockoutEntrants(this.state),
      tables: new InMemoryTables(tournaments),
      journal: this.journal,
    };
  }

  execute<Result>(
    _tournamentId: string,
    work: (repositories: CompetitionRepositories) => Promise<Result>,
  ): Promise<Result> {
    return work(this.repositories);
  }

  setBracketStatus(bracketId: string, status: BracketStatus): void {
    this.state.brackets.forEach((bracket) => {
      if (bracket.id === bracketId) {
        bracket.status = status;
      }
    });
  }

  setMatchStatus(matchId: string, status: StoredMatch['status']): void {
    this.state.matches = this.state.matches.map((match) =>
      match.id === matchId ? { ...match, status } : match,
    );
  }
}
