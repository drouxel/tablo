import type { LiveBracket, LiveMatch, LiveStanding } from '@tablo/contracts';
import type { IconNode } from '../../ui/icon/icon-node';
import type { StatusTone } from '../../ui/status-badge/status-tone';
import { CircleDashedIcon, PlayIcon } from '../../ui/icon/icons';

export interface LiveBracketStatusPresentation {
  readonly label: string;
  readonly tone: StatusTone;
  readonly icon: IconNode;
}

export interface LiveSetCount {
  readonly player1: number;
  readonly player2: number;
}

const BRACKET_STATUS_PRESENTATIONS: Readonly<
  Record<LiveBracket['status'], LiveBracketStatusPresentation>
> = {
  BROUILLON: { label: 'Inscriptions', tone: 'neutral', icon: CircleDashedIcon },
  ACTIF: { label: 'En cours', tone: 'live', icon: PlayIcon },
};

const MINUS_SIGN = '\u2212';
const PERCENT = 100;

const updateTimeFormatter = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
});

export function describeLiveBracketStatus(
  status: LiveBracket['status'],
): LiveBracketStatusPresentation {
  return BRACKET_STATUS_PRESENTATIONS[status];
}

/** Part de matchs joués d'un tableau, de 0 à 100. */
export function computeBracketProgressPercent(bracket: LiveBracket): number {
  return bracket.totalMatchCount === 0
    ? 0
    : Math.round((bracket.playedMatchCount / bracket.totalMatchCount) * PERCENT);
}

/** Heure locale « 14:41 » d'un instant ISO. */
export function formatLiveUpdateTime(generatedAt: string): string {
  return updateTimeFormatter.format(new Date(generatedAt));
}

/** Différence de manches d'un joueur : « +3 », « 0 », « −2 ». */
export function formatSetDifference(standing: Pick<LiveStanding, 'setsWon' | 'setsLost'>): string {
  const difference = standing.setsWon - standing.setsLost;
  if (difference > 0) {
    return `+${difference}`;
  }
  return difference < 0 ? `${MINUS_SIGN}${Math.abs(difference)}` : '0';
}

/** Manches gagnées par chaque joueur d'un match, ou null sans manche jouée. */
export function countMatchSets(match: LiveMatch): LiveSetCount | null {
  if (match.sets === null || match.sets.length === 0) {
    return null;
  }
  return {
    player1: match.sets.filter((set) => set.player1Points > set.player2Points).length,
    player2: match.sets.filter((set) => set.player2Points > set.player1Points).length,
  };
}

/** Score d'un match terminé, « 3 – 1 », ou null s'il n'y a pas de score à montrer. */
export function formatMatchSetScore(match: LiveMatch): string | null {
  const count = match.status === 'TERMINE' ? countMatchSets(match) : null;
  return count === null ? null : `${count.player1} – ${count.player2}`;
}

/** Libellé de table : « Poule A · Tableau A », ou le seul tableau hors poule. */
export function describeMatchOrigin(match: Pick<LiveMatch, 'poolName' | 'bracketName'>): string {
  return match.poolName === null ? match.bracketName : `${match.poolName} · ${match.bracketName}`;
}
