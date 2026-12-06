import type {
  BracketConfiguration,
  BracketStatus,
  MatchStatus,
  PlayerGlobalStatus,
  PlayerIdentity,
  SetScore,
} from '@tablo/domain';
import type { TableRecord, TournamentReadPort } from '../../tournaments/ports/tournament-ports';

export interface PlayerRecord {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly rating: number;
  readonly globalStatus: PlayerGlobalStatus;
  readonly bracketIds: readonly string[];
}

export interface NewPlayer extends PlayerIdentity {
  readonly id: string;
}

export interface NewPlayerWithRegistrations extends NewPlayer {
  readonly bracketIds: readonly string[];
}

export interface BracketRecord extends BracketConfiguration {
  readonly id: string;
  readonly status: BracketStatus;
  readonly registeredPlayerCount: number;
}

export interface PoolRecord {
  readonly id: string;
  readonly name: string;
  readonly playerIds: readonly string[];
}

export interface MatchRecord {
  readonly id: string;
  readonly bracketId: string;
  readonly poolId: string | null;
  readonly position: number;
  readonly player1Id: string | null;
  readonly player2Id: string | null;
  readonly status: MatchStatus;
  readonly tableNumber: number | null;
  readonly sets: readonly SetScore[] | null;
  readonly winnerId: string | null;
  readonly forfeitedPlayerId: string | null;
  readonly startedAt: Date | null;
  readonly submittedAt: Date | null;
  readonly finishedAt: Date | null;
}

/** État d'un match tel qu'il est enregistré après une action du cycle de vie. */
export type MatchUpdate = Pick<
  MatchRecord,
  | 'status'
  | 'tableNumber'
  | 'sets'
  | 'winnerId'
  | 'forfeitedPlayerId'
  | 'startedAt'
  | 'submittedAt'
  | 'finishedAt'
>;

export interface NewMatch {
  readonly id: string;
  readonly poolId: string;
  readonly position: number;
  readonly player1Id: string;
  readonly player2Id: string;
}

export interface NewPool {
  readonly id: string;
  readonly name: string;
  readonly playerIds: readonly string[];
  readonly matches: readonly NewMatch[];
}

export interface PoolContentUpdate {
  readonly poolId: string;
  readonly playerIds: readonly string[];
  readonly matches: readonly NewMatch[];
}

export interface PlayerRepository {
  findById(tournamentId: string, playerId: string): Promise<PlayerRecord | undefined>;
  listByTournament(tournamentId: string): Promise<PlayerRecord[]>;
  listRegisteredInBracket(tournamentId: string, bracketId: string): Promise<PlayerRecord[]>;
  create(tournamentId: string, player: NewPlayer): Promise<void>;
  /** Crée tous les joueurs et leurs inscriptions de façon atomique. */
  createManyWithRegistrations(
    tournamentId: string,
    players: readonly NewPlayerWithRegistrations[],
  ): Promise<void>;
  updateIdentity(tournamentId: string, playerId: string, identity: PlayerIdentity): Promise<void>;
  updateGlobalStatus(
    tournamentId: string,
    playerId: string,
    globalStatus: PlayerGlobalStatus,
  ): Promise<void>;
  delete(tournamentId: string, playerId: string): Promise<void>;
}

export interface RegistrationRepository {
  add(tournamentId: string, playerId: string, bracketId: string): Promise<void>;
  remove(tournamentId: string, playerId: string, bracketId: string): Promise<void>;
}

export interface BracketRepository {
  findById(tournamentId: string, bracketId: string): Promise<BracketRecord | undefined>;
  listByTournament(tournamentId: string): Promise<BracketRecord[]>;
  create(
    tournamentId: string,
    bracketId: string,
    configuration: BracketConfiguration,
  ): Promise<void>;
  update(
    tournamentId: string,
    bracketId: string,
    configuration: BracketConfiguration,
  ): Promise<void>;
  updateStatus(tournamentId: string, bracketId: string, status: BracketStatus): Promise<void>;
  delete(tournamentId: string, bracketId: string): Promise<void>;
}

export interface PoolRepository {
  listByBracket(tournamentId: string, bracketId: string): Promise<PoolRecord[]>;
  /** Remplace toutes les poules et tous les matchs de poule du tableau (liste vide : les supprime). */
  replacePools(tournamentId: string, bracketId: string, pools: readonly NewPool[]): Promise<void>;
  /** Remplace les joueurs et les matchs des poules indiquées. */
  replacePoolContents(
    tournamentId: string,
    bracketId: string,
    updates: readonly PoolContentUpdate[],
  ): Promise<void>;
}

export interface MatchRepository {
  findById(tournamentId: string, matchId: string): Promise<MatchRecord | undefined>;
  listByBracket(tournamentId: string, bracketId: string): Promise<MatchRecord[]>;
  /** Tous les matchs des tableaux au statut `ACTIF`, dans l'ordre des tableaux, des poules puis des matchs. */
  listInActiveBrackets(tournamentId: string): Promise<MatchRecord[]>;
  save(tournamentId: string, matchId: string, update: MatchUpdate): Promise<void>;
}

export interface TableRepository {
  find(tournamentId: string, tableNumber: number): Promise<TableRecord | undefined>;
  occupy(tournamentId: string, tableNumber: number, matchId: string): Promise<void>;
  release(tournamentId: string, tableNumber: number): Promise<void>;
}

export interface JournalEntry {
  readonly type: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly occurredAt: Date;
}

/** Journal d'événements métier en ajout seul, écrit dans la transaction de la commande. */
export interface DomainEventJournalPort {
  append(tournamentId: string, entries: readonly JournalEntry[]): Promise<void>;
}

export interface CompetitionRepositories {
  readonly tournaments: TournamentReadPort;
  readonly players: PlayerRepository;
  readonly registrations: RegistrationRepository;
  readonly brackets: BracketRepository;
  readonly pools: PoolRepository;
  readonly matches: MatchRepository;
  readonly tables: TableRepository;
  readonly journal: DomainEventJournalPort;
}

/**
 * Exécute une commande dans une transaction qui verrouille le tournoi : les commandes d'un même
 * tournoi sont sérialisées, celles de tournois différents restent concurrentes.
 */
export interface TournamentUnitOfWorkPort {
  execute<Result>(
    tournamentId: string,
    work: (repositories: CompetitionRepositories) => Promise<Result>,
  ): Promise<Result>;
}
