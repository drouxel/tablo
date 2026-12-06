import type { BracketRanking, RankingSection } from '@tablo/contracts';
import { formatPlaceRange } from '../rankings/ranking-labels.helper';
import { PDF_MARGIN, type PdfLine, buildPdfDocument } from './pdf-document.helper';

export interface RankingExportContext {
  readonly tournamentName: string;
  readonly dateLabel: string;
  readonly generatedAt: Date;
}

const PLAYER_COLUMN_X = PDF_MARGIN + 70;
const TITLE_SIZE = 22;
const BRACKET_SIZE = 17;
const SECTION_SIZE = 12;
const ROW_SIZE = 12;

function describeScope(rankings: readonly BracketRanking[]): string {
  return rankings.length === 1 ? `Classement – ${rankings[0]?.bracketName ?? ''}` : 'Classements';
}

function buildHeaderLines(
  rankings: readonly BracketRanking[],
  context: RankingExportContext,
): PdfLine[] {
  return [
    {
      cells: [{ text: context.tournamentName, x: PDF_MARGIN }],
      fontSize: TITLE_SIZE,
      isBold: true,
      spaceBefore: 0,
    },
    {
      cells: [{ text: describeScope(rankings), x: PDF_MARGIN }],
      fontSize: 14,
      isBold: false,
      spaceBefore: 4,
    },
    {
      cells: [{ text: context.dateLabel, x: PDF_MARGIN }],
      fontSize: 11,
      isBold: false,
      spaceBefore: 2,
      hasRuleBelow: true,
    },
  ];
}

function buildSectionLines(section: RankingSection): PdfLine[] {
  const heading: PdfLine = {
    cells: [{ text: section.title, x: PDF_MARGIN }],
    fontSize: SECTION_SIZE,
    isBold: true,
    spaceBefore: 14,
    hasRuleBelow: true,
    isKeptWithNext: true,
  };
  const rows = section.entries.map((entry): PdfLine => ({
    cells: [
      { text: formatPlaceRange(entry.placeFrom, entry.placeTo), x: PDF_MARGIN },
      { text: entry.displayName, x: PLAYER_COLUMN_X },
    ],
    fontSize: ROW_SIZE,
    isBold: false,
    spaceBefore: 3,
  }));
  return [heading, ...rows];
}

function buildBracketLines(ranking: BracketRanking, isPageBreakBefore: boolean): PdfLine[] {
  const suffix = ranking.isComplete ? '' : ' (provisoire)';
  const heading: PdfLine = {
    cells: [{ text: `${ranking.bracketName}${suffix}`, x: PDF_MARGIN }],
    fontSize: BRACKET_SIZE,
    isBold: true,
    spaceBefore: 22,
    isKeptWithNext: true,
    isPageBreakBefore,
  };
  return [heading, ...ranking.sections.flatMap(buildSectionLines)];
}

/** PDF des classements, une page de départ par tableau, prêt pour l'affichage ou l'impression. */
export function buildRankingsPdf(
  rankings: readonly BracketRanking[],
  context: RankingExportContext,
): Uint8Array<ArrayBuffer> {
  const lines = [
    ...buildHeaderLines(rankings, context),
    ...rankings.flatMap((ranking, index) => buildBracketLines(ranking, index > 0)),
  ];
  return buildPdfDocument(lines, {
    title: `${describeScope(rankings)} – ${context.tournamentName}`,
    author: context.tournamentName,
    creationDate: context.generatedAt,
  });
}
