import { Injectable } from '@angular/core';
import type { BracketRanking } from '@tablo/contracts';
import type { RankingExportContext } from './ranking-pdf.helper';

export type RankingExportFormat = 'csv' | 'pdf';

/** Charge à la demande le code de génération des exports, hors du paquet initial. */
@Injectable({ providedIn: 'root' })
export class RankingDownloadService {
  async download(
    format: RankingExportFormat,
    rankings: readonly BracketRanking[],
    context: RankingExportContext,
  ): Promise<void> {
    const exporter = await import('./ranking-export');
    if (format === 'csv') {
      exporter.downloadRankingsCsv(rankings);
    } else {
      exporter.downloadRankingsPdf(rankings, context);
    }
  }
}
