import { normalizePersonName } from './player-rules';

/** Valeurs d'une cellule « tableau » (séparées par `,` ou `;`), nettoyées, sans valeur vide. */
export function splitBracketCell(cell: string): string[] {
  return cell
    .split(/[,;]/)
    .map(normalizePersonName)
    .filter((value) => value.length > 0);
}
