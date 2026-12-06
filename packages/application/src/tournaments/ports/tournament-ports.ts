import type { MultiBracketPolicy, ScoreEntryMode } from '@tablo/domain';

export type TableStatus = 'LIBRE' | 'OCCUPEE';

export interface TournamentRecord {
  readonly id: string;
  readonly name: string;
  readonly date: string;
  readonly tableCount: number;
  readonly multiBracketPolicy: MultiBracketPolicy;
  readonly scoreEntryMode: ScoreEntryMode;
  readonly publicBaseUrl: string | null;
  readonly refereePinHash: string;
  readonly refereePinVersion: number;
}

export interface NewTournament {
  readonly id: string;
  readonly name: string;
  readonly date: string;
  readonly multiBracketPolicy: MultiBracketPolicy;
  readonly scoreEntryMode: ScoreEntryMode;
  readonly refereePinHash: string;
  readonly tableNumbers: readonly number[];
}

export interface TableRecord {
  readonly number: number;
  readonly status: TableStatus;
}

export interface TournamentReadPort {
  findById(tournamentId: string): Promise<TournamentRecord | undefined>;
  findTablesByTournamentId(tournamentId: string): Promise<TableRecord[]>;
}

export interface TournamentWritePort {
  /** Enregistre le tournoi et ses tables `LIBRE` de façon atomique. */
  createWithTables(tournament: NewTournament): Promise<void>;
  updatePublicBaseUrl(tournamentId: string, publicBaseUrl: string | null): Promise<void>;
}
