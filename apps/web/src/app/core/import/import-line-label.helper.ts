import type { FormImportLine, FormImportResult } from '@tablo/domain';
import { formatCountLabel } from '../format/count-label.helper';
import { describeImportLineError } from '../players/player-labels.helper';

export interface FormImportSummary {
  readonly playerCount: number;
  readonly registrationCount: number;
  readonly blankCount: number;
  readonly duplicateCount: number;
  readonly excludedCount: number;
  readonly errorCount: number;
}

/** Décrit l'état d'une ligne de l'aperçu, en toutes lettres. */
export function describeFormImportLine(line: FormImportLine): string {
  switch (line.status) {
    case 'IMPORTED':
      return 'OK';
    case 'DUPLICATE_IGNORED':
      return `Doublon de la ligne ${line.keptLineNumber ?? '?'} — ignoré${
        line.hasDifferentBrackets ? ' (tableaux différents)' : ''
      }`;
    case 'EXCLUDED':
      return 'Écartée';
    case 'ERROR':
      return `Erreur : ${describeImportLineError({
        lineNumber: line.lineNumber,
        code: line.errorCode ?? '',
        detail: null,
      })}`;
    case 'BLANK':
      return 'Ligne vide ignorée';
  }
}

/** Une ligne est une anomalie quand elle n'est ni importée ni vide. */
export function isFormImportAnomaly(line: FormImportLine): boolean {
  return line.status !== 'IMPORTED' && line.status !== 'BLANK';
}

export function summarizeFormImport(result: FormImportResult): FormImportSummary {
  const countStatus = (status: FormImportLine['status']): number =>
    result.lines.filter((line) => line.status === status).length;
  return {
    playerCount: result.rows.length,
    registrationCount: result.rows.reduce((total, row) => total + row.bracketNames.length, 0),
    blankCount: countStatus('BLANK'),
    duplicateCount: countStatus('DUPLICATE_IGNORED'),
    excludedCount: countStatus('EXCLUDED'),
    errorCount: countStatus('ERROR'),
  };
}

/** Compteurs de l'aperçu ; les compteurs d'anomalies à zéro sont omis. */
export function describeFormImportSummary(summary: FormImportSummary): string[] {
  const optionalCounters: readonly (readonly [number, string, string])[] = [
    [summary.blankCount, 'ligne vide ignorée', 'lignes vides ignorées'],
    [summary.duplicateCount, 'doublon ignoré', 'doublons ignorés'],
    [summary.excludedCount, 'ligne écartée', 'lignes écartées'],
    [summary.errorCount, 'erreur', 'erreurs'],
  ];
  return [
    formatCountLabel(summary.playerCount, 'joueur à importer', 'joueurs à importer'),
    formatCountLabel(summary.registrationCount, 'inscription', 'inscriptions'),
    ...optionalCounters
      .filter(([count]) => count > 0)
      .map(([count, singular, plural]) => formatCountLabel(count, singular, plural)),
  ];
}
