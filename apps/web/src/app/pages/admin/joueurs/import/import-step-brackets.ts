import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ImportWizardStore } from '../../../../core/import/import-wizard.store';
import { Alert } from '../../../../ui/alert/alert';

const NO_REGISTRATION_VALUE = '__none__';

@Component({
  selector: 'app-import-step-brackets',
  imports: [Alert, RouterLink],
  templateUrl: './import-step-brackets.html',
  styleUrl: './import-step-brackets.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportStepBrackets {
  readonly tournamentId = input.required<string>();
  readonly createBracketRequested = output();

  protected readonly store = inject(ImportWizardStore);
  protected readonly noRegistrationValue = NO_REGISTRATION_VALUE;

  protected choose(groupKey: string, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.store.chooseBracket(groupKey, value === NO_REGISTRATION_VALUE ? null : value);
  }

  protected selectedValue(groupKey: string): string | undefined {
    const selection = this.store.bracketSelection();
    return selection.has(groupKey) ? (selection.get(groupKey) ?? NO_REGISTRATION_VALUE) : undefined;
  }
}
