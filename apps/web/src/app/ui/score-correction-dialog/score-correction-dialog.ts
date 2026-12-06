import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { SetScoreResponse } from '@tablo/contracts';
import type { MatchScoreRules } from '@tablo/domain';
import type { CorrectionCascade } from '../../core/room/correction-cascade.helper';
import { CorrectionCascadeNotice } from '../correction-cascade-notice/correction-cascade-notice';
import { Alert } from '../alert/alert';
import { Modal } from '../modal/modal';
import { SetScoreForm } from '../set-score-form/set-score-form';

/** Fenêtre de correction du score d'un match terminé : formulaire prérempli et erreurs du serveur. */
@Component({
  selector: 'app-score-correction-dialog',
  imports: [Alert, CorrectionCascadeNotice, Modal, SetScoreForm],
  template: `
    <app-modal heading="Corriger le score" (closeRequested)="cancelled.emit()">
      <p class="intro">
        Le nouveau score remplace celui de {{ player1Name() }} – {{ player2Name() }}. Le classement
        de la poule est recalculé.
      </p>
      <app-set-score-form
        [rules]="rules()"
        [player1Name]="player1Name()"
        [player2Name]="player2Name()"
        [initialSets]="sets()"
        [serverViolations]="serverViolations()"
        [isPending]="isPending()"
        submitLabel="Enregistrer la correction"
        (submitted)="submitted.emit($event)"
        (cancelled)="cancelled.emit()"
      />
      @if (cascade(); as currentCascade) {
        <app-correction-cascade-notice
          [cascade]="currentCascade"
          [isPending]="isPending()"
          (confirmed)="invalidationConfirmed.emit()"
        />
      }
      @if (errorMessage(); as message) {
        <app-alert>{{ message }}</app-alert>
      }
    </app-modal>
  `,
  styles: '.intro { color: var(--color-ink-muted); font-size: var(--text-sm); }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScoreCorrectionDialog {
  readonly player1Name = input.required<string>();
  readonly player2Name = input.required<string>();
  readonly rules = input.required<MatchScoreRules>();
  readonly sets = input.required<readonly SetScoreResponse[]>();
  readonly serverViolations = input<readonly string[]>([]);
  readonly errorMessage = input<string | null>(null);
  readonly cascade = input<CorrectionCascade | null>(null);
  readonly isPending = input(false);
  readonly submitted = output<readonly SetScoreResponse[]>();
  readonly invalidationConfirmed = output();
  readonly cancelled = output();
}
