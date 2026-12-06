import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Alert } from '../alert/alert';
import { Icon } from '../icon/icon';
import { LoaderIcon } from '../icon/icons';
import { Modal } from '../modal/modal';

/** Demande une confirmation explicite avant une action irréversible ; le texte de la question est projeté. */
@Component({
  selector: 'app-confirm-dialog',
  imports: [Alert, Icon, Modal],
  templateUrl: './confirm-dialog.html',
  styleUrl: './confirm-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog {
  readonly heading = input.required<string>();
  readonly confirmLabel = input.required<string>();
  readonly isDanger = input(false);
  readonly isPending = input(false);
  readonly errorMessage = input<string | null>(null);
  readonly confirmed = output();
  readonly cancelled = output();

  protected readonly loaderIcon = LoaderIcon;
}
