import type { BracketRanking } from '@tablo/contracts';
import { formatPlaceRange } from '../rankings/ranking-labels.helper';

const BYTE_ORDER_MARK = '\uFEFF';
const SEPARATOR = ';';
const LINE_BREAK = '\r\n';
const HEADER = ['Tableau', 'Section', 'Place', 'Joueur'];
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/** Protège une cellule : guillemets doublés, entourée de guillemets si besoin, formules neutralisées. */
export function escapeCsvCell(value: string): string {
  const safeValue = FORMULA_PREFIX.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safeValue) ? `"${safeValue.replaceAll('"', '""')}"` : safeValue;
}

/** CSV UTF-8 avec BOM, séparateur `;`, colonnes Tableau;Section;Place;Joueur. */
export function buildRankingsCsv(rankings: readonly BracketRanking[]): string {
  const rows = rankings.flatMap((ranking) =>
    ranking.sections.flatMap((section) =>
      section.entries.map((entry) => [
        ranking.bracketName,
        section.title,
        formatPlaceRange(entry.placeFrom, entry.placeTo),
        entry.displayName,
      ]),
    ),
  );
  const lines = [HEADER, ...rows].map((row) => row.map(escapeCsvCell).join(SEPARATOR));
  return `${BYTE_ORDER_MARK}${lines.join(LINE_BREAK)}${LINE_BREAK}`;
}
