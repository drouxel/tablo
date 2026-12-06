import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { PublicMatchView } from '@tablo/contracts';

interface ScoreCell {
  readonly points: number;
  readonly isWon: boolean;
}

interface ScoreRow {
  readonly playerName: string;
  readonly cells: readonly ScoreCell[];
}

/** Tableau des points de chaque joueur manche par manche, en chiffres tabulaires. */
@Component({
  selector: 'app-set-scores-table',
  templateUrl: './set-scores-table.html',
  styleUrl: './set-scores-table.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetScoresTable {
  readonly match = input.required<PublicMatchView>();

  protected readonly setNumbers = computed(() =>
    (this.match().sets ?? []).map((_, index) => index + 1),
  );
  protected readonly rows = computed<readonly ScoreRow[]>(() => {
    const { player1, player2, sets } = this.match();
    const playedSets = sets ?? [];
    return [
      {
        playerName: player1.displayName,
        cells: playedSets.map((set) => ({
          points: set.player1Points,
          isWon: set.player1Points > set.player2Points,
        })),
      },
      {
        playerName: player2.displayName,
        cells: playedSets.map((set) => ({
          points: set.player2Points,
          isWon: set.player2Points > set.player1Points,
        })),
      },
    ];
  });
}
