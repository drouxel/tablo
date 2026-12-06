import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { CorrectionCascade } from '../../core/room/correction-cascade.helper';
import { Alert } from '../alert/alert';

/** Explique l'effet en cascade d'une correction : matchs aval bloquants ou résultats à effacer. */
@Component({
  selector: 'app-correction-cascade-notice',
  imports: [Alert],
  template: `
    @if (cascade().kind === 'blocked') {
      <app-alert>
        Correction impossible : ces matchs suivants sont en cours ou à valider. Terminez-les ou
        annulez-les d’abord.
      </app-alert>
    } @else {
      <app-alert tone="warning">
        Cette correction change le vainqueur : les résultats suivants seront effacés.
      </app-alert>
    }
    <ul class="matches" aria-label="Matchs concernés">
      @for (match of cascade().matches; track match.matchId) {
        <li>
          <strong>{{ match.label }}</strong>
          <span>{{ match.playersLabel }}</span>
        </li>
      }
    </ul>
    @if (cascade().kind === 'needs-confirmation') {
      <button
        type="button"
        class="button button-primary"
        [disabled]="isPending()"
        (click)="confirmed.emit()"
      >
        Corriger et effacer ces résultats
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }
    .matches {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: var(--text-sm);
    }
    .matches li {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
    .matches span {
      color: var(--color-ink-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CorrectionCascadeNotice {
  readonly cascade = input.required<CorrectionCascade>();
  readonly isPending = input(false);
  readonly confirmed = output();
}
