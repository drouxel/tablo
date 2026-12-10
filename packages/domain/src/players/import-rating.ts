import { DEFAULT_PLAYER_RATING } from './player-rules';

const RATING_PATTERN = /^\d+(?:[.,]\d+)?$/;

/** Niveau d'une cellule : vide → niveau par défaut, nombre (espaces et virgule décimale tolérés) arrondi vers le bas, sinon `null`. */
export function parseImportRating(text: string): number | null {
  const compactText = text.replace(/\s+/g, '');
  if (compactText.length === 0) {
    return DEFAULT_PLAYER_RATING;
  }
  return RATING_PATTERN.test(compactText)
    ? Math.floor(Number(compactText.replace(',', '.')))
    : null;
}

export function isNumericCell(text: string): boolean {
  return text.trim().length > 0 && parseImportRating(text) !== null;
}
