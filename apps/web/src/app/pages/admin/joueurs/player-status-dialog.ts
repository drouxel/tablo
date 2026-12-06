import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { Player } from '@tablo/contracts';
import { PlayerDirectoryStore } from '../../../core/players/player-directory.store';
import {
  type PlayerGlobalStatus,
  formatPlayerName,
} from '../../../core/players/player-display.helper';
import { describePlayerActionFailure } from '../../../core/players/player-failure.helper';
import {
  type ForfeitOutcomeMessage,
  PLAYER_STATUS_PRESENTATIONS,
  describeForfeitOutcome,
} from '../../../core/players/player-labels.helper';
import { Alert } from '../../../ui/alert/alert';
import { Icon } from '../../../ui/icon/icon';
import { LoaderIcon } from '../../../ui/icon/icons';
import { Modal } from '../../../ui/modal/modal';
import { StatusBadge } from '../../../ui/status-badge/status-badge';

const REVERSIBLE_STATUSES: readonly PlayerGlobalStatus[] = ['PRESENT', 'ABSENT'];

@Component({
  selector: 'app-player-status-dialog',
  imports: [Alert, Icon, Modal, StatusBadge],
  templateUrl: './player-status-dialog.html',
  styleUrl: './player-status-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerStatusDialog {
  readonly player = input.required<Player>();
  readonly forfeitDeclared = output<ForfeitOutcomeMessage>();
  readonly closed = output();

  protected readonly loaderIcon = LoaderIcon;
  protected readonly forfeitPresentation = PLAYER_STATUS_PRESENTATIONS.FORFAIT;
  protected readonly playerName = computed(() => formatPlayerName(this.player()));
  protected readonly statusChoices = computed(() =>
    REVERSIBLE_STATUSES.map((status) => ({
      status,
      presentation: PLAYER_STATUS_PRESENTATIONS[status],
      isCurrent: this.player().globalStatus === status,
    })),
  );
  protected readonly isConfirmingForfeit = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  private readonly directory = inject(PlayerDirectoryStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected askForfeitConfirmation(): void {
    this.errorMessage.set(null);
    this.isConfirmingForfeit.set(true);
    this.focusAfterRender();
  }

  protected cancelForfeit(): void {
    this.errorMessage.set(null);
    this.isConfirmingForfeit.set(false);
    this.focusAfterRender();
  }

  protected async applyStatus(status: PlayerGlobalStatus): Promise<void> {
    if (this.isSubmitting()) {
      return;
    }
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    const result = await this.directory.changeStatus(this.player().id, status);
    this.isSubmitting.set(false);
    if (!result.isOk) {
      this.errorMessage.set(describePlayerActionFailure(result.failure));
    } else if (status === 'FORFAIT') {
      this.forfeitDeclared.emit(
        describeForfeitOutcome(this.playerName(), result.value.forfeitCascade),
      );
    } else {
      this.closed.emit();
    }
  }

  private focusAfterRender(): void {
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('[data-autofocus]')?.focus(),
      { injector: this.injector },
    );
  }
}
