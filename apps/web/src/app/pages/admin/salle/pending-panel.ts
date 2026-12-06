import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../../../ui/icon/icon';
import { PencilIcon, XIcon } from '../../../ui/icon/icons';
import { CheckIcon, Volume2Icon, VolumeXIcon } from '../../../ui/icon/room-icons';
import type { PendingItemView } from './room-panel.helper';

/** Scores soumis par les tables, à valider : valider, corriger ou rejeter en un clic. */
@Component({
  selector: 'app-pending-panel',
  imports: [Icon],
  templateUrl: './pending-panel.html',
  styleUrl: './pending-panel.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PendingPanel {
  readonly items = input.required<readonly PendingItemView[]>();
  readonly isSoundEnabled = input.required<boolean>();
  readonly isBusy = input.required<boolean>();
  readonly validateRequested = output<string>();
  readonly correctRequested = output<string>();
  readonly rejectRequested = output<string>();
  readonly soundToggled = output();

  protected readonly checkIcon = CheckIcon;
  protected readonly pencilIcon = PencilIcon;
  protected readonly xIcon = XIcon;
  protected readonly volume2Icon = Volume2Icon;
  protected readonly volumeXIcon = VolumeXIcon;
}
