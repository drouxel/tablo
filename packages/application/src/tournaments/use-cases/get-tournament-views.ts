import type { MultiBracketPolicy, ScoreEntryMode } from '@tablo/domain';
import { TournamentNotFoundError } from '../errors';
import type { TableRecord, TournamentReadPort } from '../ports/tournament-ports';

export interface TournamentPublicInfo {
  readonly id: string;
  readonly name: string;
  readonly date: string;
  readonly tableCount: number;
  readonly scoreEntryMode: ScoreEntryMode;
}

export interface TournamentAdminView extends TournamentPublicInfo {
  readonly multiBracketPolicy: MultiBracketPolicy;
  readonly publicBaseUrl: string | null;
  readonly isPublicBaseUrlCustomized: boolean;
  readonly tables: readonly TableRecord[];
}

export interface TournamentAdminViewDependencies {
  readonly tournamentReadPort: TournamentReadPort;
  readonly defaultPublicBaseUrl: string | undefined;
}

/** Retourne les informations d'un tournoi visibles sans authentification. */
export async function getTournamentPublicInfo(
  tournamentReadPort: TournamentReadPort,
  tournamentId: string,
): Promise<TournamentPublicInfo> {
  const tournament = await tournamentReadPort.findById(tournamentId);
  if (tournament === undefined) {
    throw new TournamentNotFoundError(tournamentId);
  }
  return {
    id: tournament.id,
    name: tournament.name,
    date: tournament.date,
    tableCount: tournament.tableCount,
    scoreEntryMode: tournament.scoreEntryMode,
  };
}

/** Retourne la configuration complète du tournoi, ses tables et l'URL de base effective des QR codes. */
export async function getTournamentAdminView(
  dependencies: TournamentAdminViewDependencies,
  tournamentId: string,
): Promise<TournamentAdminView> {
  const { tournamentReadPort, defaultPublicBaseUrl } = dependencies;
  const tournament = await tournamentReadPort.findById(tournamentId);
  if (tournament === undefined) {
    throw new TournamentNotFoundError(tournamentId);
  }
  return {
    ...(await getTournamentPublicInfo(tournamentReadPort, tournamentId)),
    multiBracketPolicy: tournament.multiBracketPolicy,
    publicBaseUrl: tournament.publicBaseUrl ?? defaultPublicBaseUrl ?? null,
    isPublicBaseUrlCustomized: tournament.publicBaseUrl !== null,
    tables: await tournamentReadPort.findTablesByTournamentId(tournamentId),
  };
}
