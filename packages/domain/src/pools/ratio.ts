export interface Ratio {
  readonly numerator: number;
  readonly denominator: number;
}

/** Crée un quotient ; `0/0` vaut zéro et un dénominateur nul avec un numérateur positif vaut l'infini. */
export function createRatio(numerator: number, denominator: number): Ratio {
  const isUndefinedQuotient = numerator === 0 && denominator === 0;
  return isUndefinedQuotient ? { numerator: 0, denominator: 1 } : { numerator, denominator };
}

/**
 * Compare deux quotients par produit en croix, sans division ni flottant.
 * Retourne un nombre positif si `first` est supérieur, négatif s'il est inférieur, zéro s'ils sont égaux.
 */
export function compareRatios(first: Ratio, second: Ratio): number {
  return Math.sign(first.numerator * second.denominator - second.numerator * first.denominator);
}
