import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { LiveMatch, LivePool } from '@tablo/contracts';
import {
  formatMatchSetScore,
  formatSetDifference,
} from '../../../core/live/live-presentation.helper';
import { CircleCheckIcon, ClockIcon, EqualIcon } from '../../../ui/icon/icons';
import { LiveChip } from '../live-chip/live-chip';

type MatchRowState = 'pending' | 'playing' | 'validating' | 'finished' | 'forfeited';

interface MatchRow {
  readonly matchId: string;
  readonly player1Name: string;
  readonly player2Name: string;
  readonly isPlayer1Winner: boolean;
  readonly isPlayer2Winner: boolean;
  readonly state: MatchRowState;
  readonly centerLabel: string;
}

interface StandingRow {
  readonly playerId: string;
  readonly rank: number;
  readonly displayName: string;
  readonly matchPoints: number;
  readonly record: string;
  readonly setDifference: string;
  readonly isTieUnresolved: boolean;
}

interface PoolCard {
  readonly poolId: string;
  readonly name: string;
  readonly bracketName: string;
  readonly isComplete: boolean;
  readonly standings: readonly StandingRow[];
  readonly matches: readonly MatchRow[];
}

const EN_DASH = '\u2013';

function resolveMatchRowState(match: LiveMatch): MatchRowState {
  if (match.forfeitedPlayerId !== null) {
    return 'forfeited';
  }
  if (match.status === 'TERMINE') {
    return 'finished';
  }
  if (match.status === 'EN_COURS') {
    return 'playing';
  }
  return match.status === 'A_VALIDER' ? 'validating' : 'pending';
}

function describeCenterLabel(match: LiveMatch, state: MatchRowState): string {
  const labels: Record<MatchRowState, string> = {
    pending: EN_DASH,
    playing: 'En cours',
    validating: 'En validation',
    forfeited: 'Forfait',
    finished: formatMatchSetScore(match) ?? EN_DASH,
  };
  return labels[state];
}

function toMatchRow(match: LiveMatch): MatchRow {
  const state = resolveMatchRowState(match);
  const isFinished = state === 'finished' || state === 'forfeited';
  return {
    matchId: match.matchId,
    player1Name: match.player1.displayName,
    player2Name: match.player2.displayName,
    isPlayer1Winner: isFinished && match.winnerId === match.player1.id,
    isPlayer2Winner: isFinished && match.winnerId === match.player2.id,
    state,
    centerLabel: describeCenterLabel(match, state),
  };
}

function toPoolCard(pool: LivePool): PoolCard {
  return {
    poolId: pool.poolId,
    name: pool.name,
    bracketName: pool.bracketName,
    isComplete: pool.isComplete,
    standings: pool.standings.map((standing) => ({
      playerId: standing.playerId,
      rank: standing.rank,
      displayName: standing.displayName,
      matchPoints: standing.matchPoints,
      record: `${standing.wins}${EN_DASH}${standing.losses}`,
      setDifference: formatSetDifference(standing),
      isTieUnresolved: standing.isTieUnresolved && standing.matchesPlayed > 0,
    })),
    matches: pool.matches.map(toMatchRow),
  };
}

@Component({
  selector: 'app-live-pools-view',
  imports: [LiveChip],
  templateUrl: './live-pools-view.html',
  styleUrl: './live-pools-view.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LivePoolsView {
  protected readonly checkIcon = CircleCheckIcon;
  protected readonly clockIcon = ClockIcon;
  protected readonly equalIcon = EqualIcon;

  readonly pools = input.required<readonly LivePool[]>();
  readonly pageLabel = input<string | null>(null);

  protected readonly cards = computed(() => this.pools().map(toPoolCard));
}
