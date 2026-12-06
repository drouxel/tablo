/** Fournit l'heure courante ; permet des tests déterministes. */
export interface ClockPort {
  now(): Date;
}
