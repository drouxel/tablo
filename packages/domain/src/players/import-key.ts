/** Clé de comparaison d'un texte saisi à la main : minuscules, sans accents, ponctuation réduite à un espace. */
export function normalizeImportKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
