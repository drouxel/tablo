import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { Player } from '@tablo/contracts';
import { BracketListStore } from '../../../core/brackets/bracket-list.store';
import { PlayerDirectoryStore } from '../../../core/players/player-directory.store';
import { formatPlayerName } from '../../../core/players/player-display.helper';
import {
  describePlayerActionFailure,
  readRegistrationConflict,
} from '../../../core/players/player-failure.helper';
import { describeRegistrationConflict } from '../../../core/players/player-labels.helper';
import { Alert } from '../../../ui/alert/alert';
import { Modal } from '../../../ui/modal/modal';
import {
  LOCKED_REGISTRATION_EXPLANATION,
  type RegistrationRowView,
  buildRegistrationRows,
} from './player-registration.helper';

interface PendingConflict {
  readonly bracketId: string;
  readonly message: string;
}

@Component({
  selector: 'app-player-registrations-dialog',
  imports: [Alert, Modal],
  templateUrl: './player-registrations-dialog.html',
  styleUrl: './player-registrations-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayerRegistrationsDialog {
  readonly player = input.required<Player>();
  readonly closed = output();

  protected readonly lockedExplanation = LOCKED_REGISTRATION_EXPLANATION;
  protected readonly bracketStore = inject(BracketListStore);
  protected readonly playerName = computed(() => formatPlayerName(this.player()));
  protected readonly rows = computed(() =>
    buildRegistrationRows(this.bracketStore.brackets(), this.player()),
  );
  protected readonly pendingBracketId = signal<string | null>(null);
  protected readonly conflict = signal<PendingConflict | null>(null);
  protected readonly errorMessage = signal<string | null>(null);

  private readonly directory = inject(PlayerDirectoryStore);

  protected async toggle(row: RegistrationRowView): Promise<void> {
    this.conflict.set(null);
    await this.run(row.bracketId, () =>
      row.isRegistered
        ? this.directory.unregister(this.player().id, row.bracketId)
        : this.directory.register(this.player().id, row.bracketId, false),
    );
  }

  protected async forceRegistration(): Promise<void> {
    const pendingConflict = this.conflict();
    if (pendingConflict !== null) {
      this.conflict.set(null);
      await this.run(pendingConflict.bracketId, () =>
        this.directory.register(this.player().id, pendingConflict.bracketId, true),
      );
    }
  }

  protected cancelConflict(): void {
    this.conflict.set(null);
  }

  private async run(
    bracketId: string,
    request: () => ReturnType<PlayerDirectoryStore['register']>,
  ): Promise<void> {
    if (this.pendingBracketId() !== null) {
      return;
    }
    this.pendingBracketId.set(bracketId);
    this.errorMessage.set(null);
    const result = await request();
    this.pendingBracketId.set(null);
    if (result.isOk) {
      await this.bracketStore.refresh();
      return;
    }
    const registrationConflict = readRegistrationConflict(result.failure);
    if (registrationConflict === null) {
      this.errorMessage.set(describePlayerActionFailure(result.failure));
    } else {
      this.conflict.set({
        bracketId,
        message: describeRegistrationConflict(
          registrationConflict,
          this.bracketStore.bracketNamesById(),
        ),
      });
    }
  }
}
