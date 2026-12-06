import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { moveItem } from '../../../core/final-phase/final-phase-labels.helper';
import { Alert } from '../../../ui/alert/alert';
import { Icon } from '../../../ui/icon/icon';
import { ArrowDownIcon, ArrowUpIcon, LoaderIcon } from '../../../ui/icon/icons';
import { Modal } from '../../../ui/modal/modal';

export interface TiePlayer {
  readonly id: string;
  readonly name: string;
}

/** Fenêtre « Trancher une égalité » : le juge-arbitre ordonne les joueurs à égalité parfaite. */
@Component({
  selector: 'app-tie-order-dialog',
  imports: [Alert, Icon, Modal],
  templateUrl: './tie-order-dialog.html',
  styleUrl: './tie-order-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TieOrderDialog {
  readonly players = input.required<readonly TiePlayer[]>();
  readonly isPending = input(false);
  readonly errorMessage = input<string | null>(null);
  readonly saved = output<readonly string[]>();
  readonly cancelled = output();

  protected readonly icons = { up: ArrowUpIcon, down: ArrowDownIcon, loader: LoaderIcon };
  protected readonly order = linkedSignal<readonly TiePlayer[]>(() => this.players());

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected move(index: number, direction: 'up' | 'down'): void {
    const player = this.order()[index];
    this.order.set(moveItem(this.order(), index, direction === 'up' ? -1 : 1));
    afterNextRender(() => this.focusMoveButton(player?.id ?? '', direction), {
      injector: this.injector,
    });
  }

  protected save(): void {
    this.saved.emit(this.order().map((player) => player.id));
  }

  private focusMoveButton(playerId: string, direction: 'up' | 'down'): void {
    const row = this.host.nativeElement.querySelector<HTMLElement>(
      `[data-player-id="${playerId}"]`,
    );
    const otherDirection = direction === 'up' ? 'down' : 'up';
    const sameButton = row?.querySelector<HTMLButtonElement>(`[data-direction="${direction}"]`);
    const otherButton = row?.querySelector<HTMLButtonElement>(
      `[data-direction="${otherDirection}"]`,
    );
    (sameButton?.disabled === false ? sameButton : otherButton)?.focus();
  }
}
