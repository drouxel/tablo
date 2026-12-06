import type { BracketRanking } from '@tablo/contracts';
import { buildExportFileName, downloadFile } from './file-download.helper';
import { buildRankingsCsv } from './ranking-csv.helper';
import { type RankingExportContext, buildRankingsPdf } from './ranking-pdf.helper';

const WHOLE_TOURNAMENT_LABEL = 'tournoi';

function describeFileLabel(rankings: readonly BracketRanking[]): string {
  return rankings.length === 1 ? (rankings[0]?.bracketName ?? '') : WHOLE_TOURNAMENT_LABEL;
}

/** Télécharge les classements en CSV (UTF-8 avec BOM). */
export function downloadRankingsCsv(rankings: readonly BracketRanking[]): void {
  downloadFile(
    buildRankingsCsv(rankings),
    'text/csv;charset=utf-8',
    buildExportFileName(describeFileLabel(rankings), 'csv'),
  );
}

/** Télécharge les classements en PDF. */
export function downloadRankingsPdf(
  rankings: readonly BracketRanking[],
  context: RankingExportContext,
): void {
  downloadFile(
    buildRankingsPdf(rankings, context),
    'application/pdf',
    buildExportFileName(describeFileLabel(rankings), 'pdf'),
  );
}
