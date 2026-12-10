import type { ImportPlayerRow } from '@tablo/contracts';

const COLUMN_SEPARATOR = ';';
const BRACKET_SEPARATOR = ',';

/** Convertit des lignes `Nom;Prenom;Niveau;Tableaux` (en-tête facultatif) en lignes d'import structurées. */
export function rowsOfCsv(csv: string): ImportPlayerRow[] {
  return csv
    .split('\n')
    .map((line, index) => ({ line: line.trim(), lineNumber: index + 1 }))
    .filter(({ line }) => line.length > 0 && !line.toLowerCase().startsWith('nom;'))
    .map(({ line, lineNumber }) => {
      const [lastName = '', firstName = '', rating = '', brackets = ''] =
        line.split(COLUMN_SEPARATOR);
      return {
        lineNumber,
        lastName,
        firstName,
        rating: rating === '' ? 0 : Number(rating),
        bracketNames: brackets
          .split(BRACKET_SEPARATOR)
          .map((name) => name.trim())
          .filter((name) => name.length > 0),
      };
    });
}
