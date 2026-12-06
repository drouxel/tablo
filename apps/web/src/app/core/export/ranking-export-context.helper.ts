import type { TournamentAdminView } from '@tablo/contracts';
import { formatIsoDate } from '../format/iso-date.helper';
import type { RankingExportContext } from './ranking-pdf.helper';

const UNKNOWN_TOURNAMENT_NAME = 'Tournoi';

/** Contexte des exports : nom et date du tournoi, instant de génération. */
export function buildRankingExportContext(
  tournament: Pick<TournamentAdminView, 'name' | 'date'> | null,
  generatedAt: Date,
): RankingExportContext {
  return {
    tournamentName: tournament?.name ?? UNKNOWN_TOURNAMENT_NAME,
    dateLabel: tournament === null ? '' : formatIsoDate(tournament.date),
    generatedAt,
  };
}
