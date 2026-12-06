import type { RoomMatch, SetScoreResponse } from '@tablo/contracts';
import { countSetsWon } from '@tablo/domain';

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const SECONDS_PER_HOUR = SECONDS_PER_MINUTE * MINUTES_PER_HOUR;
const MINUTE_PAD_WIDTH = 2;
const SCORE_SEPARATOR = ' – ';

/** Écrit le score en manches d'un match : « 3 – 1 ». */
export function formatSetsScore(sets: readonly SetScoreResponse[]): string {
  const setsWon = countSetsWon(sets);
  return `${setsWon.player1}${SCORE_SEPARATOR}${setsWon.player2}`;
}

/** Écrit le détail des manches : « 11-7 · 9-11 · 11-6 ». */
export function formatSetPoints(sets: readonly SetScoreResponse[]): string {
  return sets.map((set) => `${set.player1Points}-${set.player2Points}`).join(' · ');
}

/** Abrège « Lucas Martin » en « L. Martin » ; un nom sans espace reste inchangé. */
export function abbreviateDisplayName(displayName: string): string {
  const [firstName = '', ...rest] = displayName.trim().split(/\s+/);
  return rest.length === 0 ? firstName : `${firstName.charAt(0).toUpperCase()}. ${rest.join(' ')}`;
}

/** Retourne le premier mot d'un nom affiché : « Lucas Martin » donne « Lucas ». */
export function firstNameOf(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] ?? '';
}

/** Nomme une poule : « Poule B » ; un libellé qui commence déjà par « Poule » est conservé. */
export function formatPoolLabel(poolName: string): string {
  return /^poule\b/i.test(poolName) ? poolName : `Poule ${poolName}`;
}

/** Décrit l'origine d'un match : « Poule F · Seniors M », ou le seul tableau hors poule. */
export function describeMatchOrigin(bracketName: string, poolName: string | null): string {
  return poolName === null ? bracketName : `${formatPoolLabel(poolName)} · ${bracketName}`;
}

/** Écrit l'heure locale d'un instant ISO : « 14:41 ». */
export function formatClockTime(isoInstant: string, timeZone?: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    ...(timeZone === undefined ? {} : { timeZone }),
  }).format(new Date(isoInstant));
}

/** Écrit une durée écoulée entre deux instants : « 12 min », « 1 h 05 », « moins d'une minute ». */
export function formatElapsedTime(fromIsoInstant: string, now: Date): string {
  const elapsedSeconds = Math.max(
    0,
    Math.floor((now.getTime() - new Date(fromIsoInstant).getTime()) / 1000),
  );
  if (elapsedSeconds < SECONDS_PER_MINUTE) {
    return "moins d'une minute";
  }
  if (elapsedSeconds < SECONDS_PER_HOUR) {
    return `${Math.floor(elapsedSeconds / SECONDS_PER_MINUTE)} min`;
  }
  const hours = Math.floor(elapsedSeconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((elapsedSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  return `${hours} h ${String(minutes).padStart(MINUTE_PAD_WIDTH, '0')}`;
}

/** Décrit le temps de repos d'un joueur depuis la fin de son dernier match. */
export function describeRest(lastFinishedAt: string | null, now: Date): string {
  return lastFinishedAt === null
    ? "n'a pas encore joué"
    : `repos ${formatElapsedTime(lastFinishedAt, now)}`;
}

/** Écrit l'ancienneté de la dernière synchronisation : « il y a 4 s ». */
export function formatSynchronizationAge(
  lastSynchronizedAt: Date | null,
  now: Date,
): string | null {
  if (lastSynchronizedAt === null) {
    return null;
  }
  const seconds = Math.max(0, Math.floor((now.getTime() - lastSynchronizedAt.getTime()) / 1000));
  if (seconds < SECONDS_PER_MINUTE) {
    return `synchronisé il y a ${seconds} s`;
  }
  if (seconds < SECONDS_PER_HOUR) {
    return `synchronisé il y a ${Math.floor(seconds / SECONDS_PER_MINUTE)} min`;
  }
  return `synchronisé il y a ${Math.floor(seconds / SECONDS_PER_HOUR)} h`;
}

/** Retourne le nom du vainqueur d'un match terminé, ou `null` s'il n'y en a pas encore. */
export function findWinnerName(match: RoomMatch): string | null {
  const winner = [match.player1, match.player2].find((player) => player.id === match.winnerId);
  return winner?.displayName ?? null;
}

/** Retourne les manches d'un match, ou une liste vide tant qu'aucun score n'existe. */
export function listMatchSets(match: RoomMatch): readonly SetScoreResponse[] {
  return match.sets ?? [];
}
