/** Accorde un compteur en français : 0 et 1 au singulier, au-delà au pluriel (« 1 joueur », « 24 joueurs »). */
export function formatCountLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count > 1 ? plural : singular}`;
}
