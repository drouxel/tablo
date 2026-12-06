import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { PublicMatchView } from '@tablo/contracts';
import { countSetsWon } from '@tablo/domain';
import { formatSetsScore } from '../match-presentation.helper';
import { SetScoresTable } from '../set-scores-table/set-scores-table';

/** Récapitulatif d'un match terminé : vainqueur, score en manches et points de chaque manche. */
@Component({
  selector: 'app-match-recap',
  imports: [SetScoresTable],
  templateUrl: './match-recap.html',
  styleUrl: './match-recap.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchRecap {
  readonly match = input.required<PublicMatchView>();

  protected readonly winner = computed(() =>
    this.match().winnerId === this.match().player1.id ? this.match().player1 : this.match().player2,
  );
  protected readonly loser = computed(() =>
    this.winner().id === this.match().player1.id ? this.match().player2 : this.match().player1,
  );
  protected readonly scoreText = computed(() => {
    const { player1, player2 } = countSetsWon(this.match().sets ?? []);
    return formatSetsScore(player1, player2);
  });
}
