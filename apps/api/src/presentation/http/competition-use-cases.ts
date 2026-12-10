import type {
  BracketDetail,
  BracketRecord,
  PlayerImportResult,
  PlayerInput,
  PlayerRecord,
  PlayerStatusChange,
} from '@tablo/application';
import type { BracketConfiguration, PlayerGlobalStatus, PlayerImportRow } from '@tablo/domain';

/** Cas d'usage joueurs et inscriptions, déjà liés à leurs adaptateurs. */
export interface PlayerUseCases {
  listPlayers(tournamentId: string): Promise<PlayerRecord[]>;
  createPlayer(tournamentId: string, input: PlayerInput): Promise<PlayerRecord>;
  updatePlayer(tournamentId: string, playerId: string, input: PlayerInput): Promise<PlayerRecord>;
  deletePlayer(tournamentId: string, playerId: string): Promise<void>;
  changePlayerStatus(
    tournamentId: string,
    playerId: string,
    globalStatus: PlayerGlobalStatus,
  ): Promise<PlayerStatusChange>;
  registerPlayer(
    tournamentId: string,
    playerId: string,
    bracketId: string,
    shouldForce: boolean,
  ): Promise<PlayerRecord>;
  unregisterPlayer(
    tournamentId: string,
    playerId: string,
    bracketId: string,
  ): Promise<PlayerRecord>;
  importPlayers(
    tournamentId: string,
    rows: readonly PlayerImportRow[],
    shouldForcePolicyConflicts: boolean,
  ): Promise<PlayerImportResult>;
}

/** Cas d'usage de gestion des tableaux. */
export interface BracketUseCases {
  listBrackets(tournamentId: string): Promise<BracketRecord[]>;
  getBracketDetail(tournamentId: string, bracketId: string): Promise<BracketDetail>;
  createBracket(tournamentId: string, configuration: BracketConfiguration): Promise<BracketRecord>;
  updateBracket(
    tournamentId: string,
    bracketId: string,
    configuration: BracketConfiguration,
  ): Promise<BracketRecord>;
  deleteBracket(tournamentId: string, bracketId: string): Promise<void>;
}

/** Cas d'usage de génération, ajustement et validation des poules. */
export interface PoolUseCases {
  generateBracketPools(tournamentId: string, bracketId: string): Promise<BracketDetail>;
  movePlayerBetweenBracketPools(
    tournamentId: string,
    bracketId: string,
    playerId: string,
    targetPoolId: string,
  ): Promise<BracketDetail>;
  startBracket(tournamentId: string, bracketId: string): Promise<BracketDetail>;
}

export type CompetitionUseCases = PlayerUseCases & BracketUseCases & PoolUseCases;
