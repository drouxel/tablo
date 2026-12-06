import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Alert } from '../alert/alert';

@Component({
  selector: 'app-load-failure',
  imports: [Alert],
  templateUrl: './load-failure.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoadFailure {
  readonly message = input.required<string>();
  readonly retryRequested = output();
}
